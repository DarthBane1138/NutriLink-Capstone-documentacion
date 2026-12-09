const express = require('express');
const router = express.Router();

const { verificarTokenWorkerGpu } = require('../middlewares/auth.js');
const pool = require('../db/db.js');
const examenes = require('../db/examenes.js');
const almacenamiento = require('../storage/urlsFirmadas.js');
const despachador = require('../lector/despachador.js');
const { validarResultadoGpu } = require('../lector/procesador.js');
const { esUuidValido } = require('../utils/examenes.js');

/*
Endpoints del worker de la GPU: el programa del PC que relee con el VLM los exámenes marcados
"requiere GPU" (Paso 10). No es un usuario: se identifica con WORKER_GPU_TOKEN y nunca toca la base
ni R2 directamente. Pide un trabajo, descarga el archivo con la URL prefirmada que le entrega la
API y devuelve el Markdown con el mismo contrato del Procesador.

La cola es la de la GPU (db/examenes.js): solo exámenes en listo, provisorio o calidad_baja con la
marca, así que nunca compite con el despachador de la CPU. Cada toma lleva su intento, y la
devolución tiene que traerlo: un resultado atrasado de una toma ya liberada no se guarda.

El mismo worker resume con un LLM local la versión vigente del Markdown (Paso 12), con el mismo
token, por los endpoints de /resumen. Esa cola es otra: la de examen_resumen (db/examenes.js), que
solo entrega resúmenes de exámenes sin la marca, así que nunca se cruza con una relectura. Al tomar
recibe el Markdown en la respuesta, sin URL firmada, y al devolver entrega el texto o la falla, con
el intento de la toma, como en la GPU.

El resumen del paciente para la consulta (propuesta-resumen-paciente.md) lo escribe otro proceso del
mismo PC, con el mismo token, por los endpoints de /resumen_paciente. Su cola está en la base
(paciente_resumen) y estos endpoints solo llaman a sus funciones fn_*: sin intentos ni reintentos,
cada pedido se toma una vez y se cierra con el texto o la falla. La toma entrega la ficha del
paciente, que no se guarda. Los exámenes van primero: mientras haya relecturas o resúmenes de
exámenes en espera o en curso, la toma no entrega nada. Antes de revisar ese turno, la toma encola
las citas de la ventana que no tienen pedido (Paso 6), así que el resumen automático antes de la
cita no necesita un cron.

El log lleva una línea por toma y por devolución, nunca la URL firmada, el token, el Markdown, la
ficha del paciente ni el texto del resumen.

Endpoints
01. GET  /cola                             Cuántos exámenes esperan a la GPU; no cambia nada
02. POST /tomar                            Toma el siguiente y entrega la URL de descarga
03. POST /devolver/:uuid_examen            Devuelve el resultado o el error de una toma
04. GET  /resumen/cola                     Cuántos resúmenes esperan; no cambia nada
05. POST /resumen/tomar                    Toma el siguiente y entrega el Markdown que se resume
06. POST /resumen/devolver/:id_resumen     Devuelve el texto o la falla de una toma del resumen
07. POST /resumen_paciente/tomar           Toma el siguiente pedido y entrega la ficha del paciente
08. POST /resumen_paciente/devolver/:id_paciente_resumen
                                           Devuelve el texto o la falla de un pedido en curso
*/

// El Markdown de un PDF largo leído con el VLM puede pasar los 100 kB del parser global de
// index.js; por eso este router va montado antes, con su propio parser.
const LIMITE_CUERPO = '1mb';

// El error que manda el worker se guarda en ultimo_error como "codigo: mensaje" y la Web lo
// traduce por el código, así que el código tiene la forma de los demás y el mensaje es corto.
const FORMATO_CODIGO = /^[a-z][a-z0-9_]{0,39}$/;
const LARGO_MAXIMO_MENSAJE = 300;

const TOMA_NO_VIGENTE =
  'La toma ya no está vigente: se liberó por el plazo, ya se devolvió o el intento no corresponde.';

const CONTRATO_RESULTADO =
  'El resultado no cumple el contrato: ruta vlm_gpu con listo y aviso_calidad gpu, o calidad_baja y ' +
  'gpu_calidad_baja; tipo_documento A, B, C, D1 o D2; markdown no vacío; calidad entre 0 y 1 o null; ' +
  'motor de hasta 50 caracteres o null. O bien no_procesable con motivo { codigo, mensaje }.';

// Las reglas de un error, iguales en la GPU y en el resumen.
const CONTRATO_ERROR =
  `error.codigo debe ir en minúsculas con guion bajo (hasta 40 caracteres) y error.mensaje ` +
  `no puede ir vacío ni pasar de ${LARGO_MAXIMO_MENSAJE} caracteres.`;
const CONTRATO_REINTENTABLE = 'error.reintentable debe ser true o false.';

// El texto del resumen, de 40 a 1500 caracteres (el mínimo es de la nota del Paso 12.1; el máximo
// subió de 1000 en el Paso 12.6, para los puntos del prompt v4, igual que en la base, que exige solo
// el máximo), y el modelo y la versión del prompt, con el largo de sus columnas en examen_resumen.
const LARGO_MINIMO_RESUMEN = 40;
const LARGO_MAXIMO_RESUMEN = 1500;
const LARGO_MAXIMO_MODELO = 50;
const LARGO_MAXIMO_VERSION_PROMPT = 20;

// id_resumen es un integer de PostgreSQL: un número mayor daría un error de la base, no un 404.
// Vale también para id_paciente_resumen, que es del mismo tipo.
const ID_RESUMEN_MAXIMO = 2_147_483_647;

// El código con que guardarResumen() cierra un resumen que la base no aceptó.
const CODIGO_GUARDADO_FALLIDO = 'guardado_fallido';

// fn_devolver_resumen_paciente da 0 filas en los dos casos, y la tabla no se consulta por fuera de
// sus funciones.
const PEDIDO_NO_EN_CURSO = 'El pedido no existe o ya no está en curso.';

// Primero el token: así una petición sin él ni siquiera hace leer el cuerpo.
router.use(verificarTokenWorkerGpu);
router.use(express.json({ limit: LIMITE_CUERPO }));

function responderError(res, codigo, mensaje) {
  return res.status(codigo).json({ status: 'error', mensaje });
}

// De los errores de PostgreSQL se registran el código y el mensaje, nunca el detail. El prefijo
// dice de qué cola es la línea del log.
function responderErrorBase(res, error, contexto, prefijo = 'Lector GPU') {
  console.error(`${prefijo}: error al ${contexto}:`, error?.code || '', error?.message || error);
  return responderError(res, 500, 'Error del servidor.');
}

const tomaDe = (examen, intento) => ({ idExamen: examen.id_examen, intento, gpu: true });

// Un código y un mensaje que pueden ir a ultimo_error. Devuelve el mensaje recortado, o null.
function leerCodigoYMensaje(origen) {
  if (!origen || typeof origen.codigo !== 'string' || !FORMATO_CODIGO.test(origen.codigo)) return null;
  if (typeof origen.mensaje !== 'string') return null;
  const mensaje = origen.mensaje.trim();
  if (!mensaje || mensaje.length > LARGO_MAXIMO_MENSAJE) return null;
  return { codigo: origen.codigo, mensaje };
}

/*
Lee el cuerpo de una devolución: { intento, ...lo que respondería el Procesador }, o sea, el
resultado de 8 claves o { error: { codigo, mensaje, reintentable } }. Devuelve { resultado } o
{ error } con los nombres que usa la cola, o { invalida } con el motivo del rechazo.
*/
function leerDevolucion(cuerpo) {
  const traeError = cuerpo.error !== undefined && cuerpo.error !== null;
  const traeResultado = cuerpo.resultado !== undefined && cuerpo.resultado !== null;

  if (traeError === traeResultado) {
    return { invalida: 'El cuerpo debe traer un resultado o un error, no los dos ni ninguno.' };
  }

  if (traeError) {
    const leido = leerCodigoYMensaje(cuerpo.error);
    if (!leido) return { invalida: CONTRATO_ERROR };
    if (typeof cuerpo.error.reintentable !== 'boolean') {
      return { invalida: CONTRATO_REINTENTABLE };
    }
    return { error: { ...leido, reintentable: cuerpo.error.reintentable } };
  }

  const resultado = validarResultadoGpu(cuerpo);
  if (!resultado) return { invalida: CONTRATO_RESULTADO };

  // El motivo de no_procesable también va a ultimo_error: mismas reglas que un error.
  if (resultado.resultado === examenes.ESTADO_OCR.NO_PROCESABLE) {
    const motivo = leerCodigoYMensaje(resultado.motivo);
    if (!motivo) return { invalida: CONTRATO_RESULTADO };
    return { resultado: { ...resultado, motivo } };
  }

  return { resultado };
}

// Una línea por devolución, como la del despachador de la CPU, sin el Markdown.
function registrarDevolucion(examen, intento, respuesta, estado) {
  const { resultado, error } = respuesta;
  const que = resultado
    ? `Resultado ${resultado.resultado}${resultado.ruta ? ` por ${resultado.ruta}` : ''}.`
    : `Error ${error.codigo}, ${error.reintentable ? 'reintentable' : 'no reintentable'}: ${error.mensaje}`;
  console.log(
    `Lector GPU: examen ${examen.id_examen}, intento ${intento} de ${examenes.MAX_INTENTOS}. ${que} Queda en ${estado}.`
  );
}

// Caracteres como los cuentan PostgreSQL (char_length) y Python (len): por code point. length de
// JS cuenta unidades UTF-16, y ahí un emoji vale 2.
const largo = (texto) => [...texto].length;

/*
modelo o version_prompt: texto no vacío de hasta maximo caracteres. Si no es obligatorio, también
null o ausente. Devuelve el valor tal cual, null, o undefined si no cumple.
*/
function leerEtiqueta(valor, maximo, obligatorio) {
  if (valor === undefined || valor === null) return obligatorio ? undefined : null;
  if (typeof valor !== 'string' || valor.trim() === '' || largo(valor) > maximo) return undefined;
  return valor;
}

/*
Lee el cuerpo de una devolución del resumen: { intento, texto, modelo, version_prompt } o
{ intento, error: { codigo, mensaje, reintentable }, modelo, version_prompt }. Con el texto, el
modelo y la versión del prompt son obligatorios, porque la base los exige en un resumen listo; con un
error pueden ir en null. Devuelve { texto, modelo, versionPrompt } o { error, modelo, versionPrompt }
con los nombres que usa la cola, o { invalida } con el motivo del rechazo.

El texto se guarda tal cual: el mínimo se cuenta sin los espacios de los extremos, para que no lo
cumpla un texto casi vacío, y el máximo sobre el texto entero, como lo cuenta la base.
*/
function leerDevolucionResumen(cuerpo) {
  const traeError = cuerpo.error !== undefined && cuerpo.error !== null;
  const traeTexto = cuerpo.texto !== undefined && cuerpo.texto !== null;

  if (traeError === traeTexto) {
    return { invalida: 'El cuerpo debe traer el texto del resumen o un error, no los dos ni ninguno.' };
  }

  const modelo = leerEtiqueta(cuerpo.modelo, LARGO_MAXIMO_MODELO, traeTexto);
  const versionPrompt = leerEtiqueta(cuerpo.version_prompt, LARGO_MAXIMO_VERSION_PROMPT, traeTexto);
  if (modelo === undefined || versionPrompt === undefined) {
    return {
      invalida: `modelo (hasta ${LARGO_MAXIMO_MODELO} caracteres) y version_prompt (hasta ` +
        `${LARGO_MAXIMO_VERSION_PROMPT}) son obligatorios con el texto; con un error pueden ir en null.`
    };
  }

  if (traeError) {
    const leido = leerCodigoYMensaje(cuerpo.error);
    if (!leido) return { invalida: CONTRATO_ERROR };
    if (typeof cuerpo.error.reintentable !== 'boolean') {
      return { invalida: CONTRATO_REINTENTABLE };
    }
    return { error: { ...leido, reintentable: cuerpo.error.reintentable }, modelo, versionPrompt };
  }

  const texto = cuerpo.texto;
  if (typeof texto !== 'string' || largo(texto.trim()) < LARGO_MINIMO_RESUMEN || largo(texto) > LARGO_MAXIMO_RESUMEN) {
    return { invalida: `texto debe tener de ${LARGO_MINIMO_RESUMEN} a ${LARGO_MAXIMO_RESUMEN} caracteres.` };
  }
  return { texto, modelo, versionPrompt };
}

/*
Una línea por devolución del resumen: el largo del texto con su modelo y su prompt, o el código de la
falla. Nunca el texto, ni el mensaje de la falla: el de validacion puede nombrar valores del examen.
*/
function registrarDevolucionResumen(resumen, intento, respuesta, estado) {
  const que = respuesta.error
    ? `Falla ${respuesta.error.codigo}, ${respuesta.error.reintentable ? 'reintentable' : 'no reintentable'}.`
    : `Resumen de ${largo(respuesta.texto)} caracteres (${respuesta.modelo}, prompt ${respuesta.versionPrompt}).`;
  console.log(
    `Resumen: examen ${resumen.id_examen}, resumen ${resumen.id_resumen} (versión ${resumen.numero_version}), ` +
    `intento ${intento} de ${despachador.MAX_INTENTOS_RESUMEN}. ${que} Queda en ${estado}.`
  );
}

/*
Lee el cuerpo de una devolución del resumen del paciente: { texto, modelo, version_prompt } o
{ error: { codigo, mensaje }, modelo, version_prompt }. Las mismas reglas de leerDevolucionResumen(),
sin intento ni reintentable, porque el pedido no se reintenta; si llega reintentable, se ignora.
Devuelve { texto, modelo, versionPrompt } o { error, modelo, versionPrompt }, o { invalida } con el
motivo del rechazo.
*/
function leerDevolucionResumenPaciente(cuerpo) {
  const traeError = cuerpo.error !== undefined && cuerpo.error !== null;
  const traeTexto = cuerpo.texto !== undefined && cuerpo.texto !== null;

  if (traeError === traeTexto) {
    return { invalida: 'El cuerpo debe traer el texto del resumen o un error, no los dos ni ninguno.' };
  }

  const modelo = leerEtiqueta(cuerpo.modelo, LARGO_MAXIMO_MODELO, traeTexto);
  const versionPrompt = leerEtiqueta(cuerpo.version_prompt, LARGO_MAXIMO_VERSION_PROMPT, traeTexto);
  if (modelo === undefined || versionPrompt === undefined) {
    return {
      invalida: `modelo (hasta ${LARGO_MAXIMO_MODELO} caracteres) y version_prompt (hasta ` +
        `${LARGO_MAXIMO_VERSION_PROMPT}) son obligatorios con el texto; con un error pueden ir en null.`
    };
  }

  if (traeError) {
    const leido = leerCodigoYMensaje(cuerpo.error);
    if (!leido) return { invalida: CONTRATO_ERROR };
    return { error: leido, modelo, versionPrompt };
  }

  const texto = cuerpo.texto;
  if (typeof texto !== 'string' || largo(texto.trim()) < LARGO_MINIMO_RESUMEN || largo(texto) > LARGO_MAXIMO_RESUMEN) {
    return { invalida: `texto debe tener de ${LARGO_MINIMO_RESUMEN} a ${LARGO_MAXIMO_RESUMEN} caracteres.` };
  }
  return { texto, modelo, versionPrompt };
}

// Una línea por devolución del resumen del paciente, como las de exámenes: nunca el texto, ni el
// mensaje de la falla, que puede nombrar datos de la ficha.
function registrarDevolucionResumenPaciente(idPedido, respuesta, estado) {
  const que = respuesta.error
    ? `Falla ${respuesta.error.codigo}.`
    : `Resumen de ${largo(respuesta.texto)} caracteres (${respuesta.modelo}, prompt ${respuesta.versionPrompt}).`;
  console.log(`Resumen del paciente: pedido ${idPedido}. ${que} Queda en ${estado}.`);
}

/*
Encola un pedido por cada cita Reservada de la ventana (desde 1 h antes de su inicio hasta 1 h
después, en hora de Chile) que todavía no tiene uno, a nombre del nutricionista de la cita. Lo hace
fn_encolar_resumenes_citas (migración 09), que también le pone la cita a un pedido que estaba en
cola sin cita, en vez de crear otro. Lo normal es que no haga nada, y entonces no se registra; si
encola, una línea por pedido, solo con su id.

No lanza: si la base falla, lo registra y la toma sigue, para que una falla del encolado no detenga
los pedidos que ya están en la cola.
*/
async function encolarResumenesCitas() {
  try {
    const { rows } = await pool.query('SELECT * FROM fn_encolar_resumenes_citas();');
    for (const { id_paciente_resumen: idPedido, nuevo } of rows) {
      const que = nuevo
        ? 'encolado para una cita de la ventana'
        : 'que estaba en cola sin cita, queda con una cita de la ventana';
      console.log(`Resumen del paciente: pedido ${idPedido}, ${que}.`);
    }
  } catch (error) {
    console.error('Resumen del paciente: error al encolar las citas de la ventana:', error?.code || '', error?.message || error);
  }
}

/*
01. GET Cuántos exámenes esperan a la GPU y cuántos está releyendo el worker. No cambia nada.
Caso de uso: el worker, al arrancar, para anotarlo en su log; y el cliente de prueba, para revisar
el token sin tomar ningún examen.
*/
router.get('/cola', async (req, res) => {
  try {
    const cola = await examenes.contarColaGpu();
    return res.status(200).json({ status: 'ok', cola });
  } catch (error) {
    return responderErrorBase(res, error, 'contar la cola de la GPU');
  }
});

/*
02. POST Toma el examen marcado más antiguo y entrega la URL para descargarlo. El examen pasa a
procesando y conserva su versión vigente, que la Web sigue mostrando. Con la cola vacía responde
trabajo: null. Caso de uso: el worker, cada vez que está libre.
*/
router.post('/tomar', async (req, res) => {
  let examen;
  try {
    examen = await examenes.tomarSiguienteGpu();
  } catch (error) {
    return responderErrorBase(res, error, 'tomar un examen de la cola de la GPU');
  }

  if (!examen) {
    return res.status(200).json({ status: 'ok', mensaje: 'No hay exámenes en la cola de la GPU.', trabajo: null });
  }

  const intento = examen.intentos_procesamiento;

  let descarga;
  try {
    descarga = await almacenamiento.firmarDescarga({ clave: examen.clave_objeto, tipoMime: examen.tipo_mime });
  } catch (errorFirma) {
    // Se registra sin la URL, y el intento se cierra como cualquier falla reintentable.
    almacenamiento.registrarErrorAlmacenamiento('firmar la descarga para el worker de la GPU', errorFirma);
    const respuesta = {
      error: { codigo: 'firma_fallida', mensaje: 'No se pudo preparar la descarga del archivo.', reintentable: true }
    };
    const estado = await despachador.guardarResultado(tomaDe(examen, intento), respuesta);
    registrarDevolucion(examen, intento, respuesta, estado);
    return responderError(res, 502, 'No se pudo preparar la descarga del archivo. Pida otro trabajo más tarde.');
  }

  console.log(`Lector GPU: examen ${examen.id_examen}, intento ${intento} de ${examenes.MAX_INTENTOS}, tomado por el worker.`);

  return res.status(200).json({
    status: 'ok',
    trabajo: {
      uuid_examen: examen.uuid_examen,
      nombre_examen: examen.nombre_examen,
      intento,
      max_intentos: examenes.MAX_INTENTOS,
      plazo_minutos: despachador.PLAZO_TOMA_COLGADA_GPU_MIN,
      tipo_mime: examen.tipo_mime,
      tamano_bytes: examen.tamano_bytes,
      descarga: { url: descarga.url, expira_en_segundos: descarga.expiraEnSegundos }
    }
  });
});

/*
03. POST Devuelve el resultado o el error de una toma, con el intento que entregó /tomar. Guarda
con guardarResultado(), lo mismo que el despachador de la CPU. Caso de uso: el worker, al terminar
cada relectura.

Un cuerpo que no cumple el contrato se rechaza con 422 sin tocar el examen: la toma sigue abierta
hasta que llegue una devolución válida o se cumpla el plazo.
*/
router.post('/devolver/:uuid_examen', async (req, res) => {
  const uuid = req.params.uuid_examen;
  const cuerpo = req.body;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return responderError(res, 400, 'El cuerpo debe ser un objeto JSON, con Content-Type: application/json.');
  }
  const intento = cuerpo.intento;
  if (!Number.isInteger(intento) || intento < 1) {
    return responderError(res, 400, 'Falta el intento de la toma, o no es un entero positivo.');
  }

  try {
    const examen = await examenes.obtenerExamenParaWorker({ uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }
    if (!examenes.tomaGpuVigente(examen, intento)) {
      console.warn(`Lector GPU: examen ${examen.id_examen}, devolución del intento ${intento} rechazada: la toma no está vigente.`);
      return responderError(res, 409, TOMA_NO_VIGENTE);
    }

    const respuesta = leerDevolucion(cuerpo);
    if (respuesta.invalida) {
      console.warn(`Lector GPU: examen ${examen.id_examen}, devolución del intento ${intento} rechazada: no cumple el contrato.`);
      return responderError(res, 422, respuesta.invalida);
    }

    const estado = await despachador.guardarResultado(tomaDe(examen, intento), respuesta);
    const final = await examenes.obtenerExamenParaWorker({ uuid });

    // Nada se cerró: o la liberó el plazo entre la consulta y el guardado, o la base no respondió
    // ni para registrar la falla y la toma sigue abierta.
    if (estado === null) {
      if (final && examenes.tomaGpuVigente(final, intento)) {
        return responderError(res, 500, 'No se pudo guardar la devolución. La toma sigue abierta: reintente la devolución.');
      }
      return responderError(res, 409, TOMA_NO_VIGENTE);
    }

    registrarDevolucion(examen, intento, respuesta, estado);
    const datosExamen = { uuid_examen: uuid, estado_ocr: estado, requiere_gpu: final?.requiere_gpu ?? null };

    // La base no aceptó el resultado y guardarResultado lo dejó como una falla reintentable.
    if (respuesta.resultado && final?.ultimo_error?.startsWith('guardado_fallido:')) {
      return res.status(500).json({
        status: 'error',
        mensaje: 'No se pudo guardar el resultado. La toma quedó cerrada como una falla.',
        examen: datosExamen
      });
    }

    let mensaje = 'Resultado guardado.';
    if (respuesta.error) {
      mensaje = datosExamen.requiere_gpu
        ? 'Falla registrada. El examen sigue en la cola de la GPU.'
        : 'Falla registrada. El examen sale de la cola de la GPU: se agotaron los intentos o el error no se reintenta.';
    }

    return res.status(200).json({ status: 'ok', mensaje, examen: datosExamen });
  } catch (error) {
    return responderErrorBase(res, error, 'guardar la devolución del worker');
  }
});

/*
04. GET Cuántos resúmenes puede entregar la toma y cuántos está generando el worker. No cambia nada.
Caso de uso: el worker, al arrancar, para anotarlo en su log; y el cliente de prueba, para revisar
el token sin tomar ningún resumen (Paso 12.4).
*/
router.get('/resumen/cola', async (req, res) => {
  try {
    const cola = await examenes.contarColaResumen();
    return res.status(200).json({ status: 'ok', cola });
  } catch (error) {
    return responderErrorBase(res, error, 'contar la cola del resumen', 'Resumen');
  }
});

/*
05. POST Toma el resumen en cola más antiguo y entrega el Markdown que se resume, con su versión y su
aviso. El resumen pasa a en_curso; la Web lo ve como «Generando el resumen». Con la cola vacía
responde trabajo: null. Caso de uso: el worker, cuando está libre y no hay relecturas pendientes
(Paso 12.4).
*/
router.post('/resumen/tomar', async (req, res) => {
  let resumen;
  try {
    resumen = await examenes.tomarSiguienteResumen();
  } catch (error) {
    return responderErrorBase(res, error, 'tomar un resumen de la cola', 'Resumen');
  }

  if (!resumen) {
    return res.status(200).json({ status: 'ok', mensaje: 'No hay resúmenes en la cola.', trabajo: null });
  }

  console.log(
    `Resumen: examen ${resumen.id_examen}, resumen ${resumen.id_resumen} (versión ${resumen.numero_version}), ` +
    `intento ${resumen.intentos} de ${despachador.MAX_INTENTOS_RESUMEN}, tomado por el worker.`
  );

  return res.status(200).json({
    status: 'ok',
    trabajo: {
      id_resumen: resumen.id_resumen,
      nombre_examen: resumen.nombre_examen,
      numero_version: resumen.numero_version,
      aviso_calidad: resumen.aviso,
      intento: resumen.intentos,
      max_intentos: despachador.MAX_INTENTOS_RESUMEN,
      plazo_minutos: despachador.PLAZO_TOMA_COLGADA_RESUMEN_MIN,
      markdown: resumen.contenido_markdown
    }
  });
});

/*
06. POST Devuelve el texto o la falla de una toma del resumen, con el intento que entregó /resumen/tomar.
Guarda con guardarResumen() del despachador. Caso de uso: el worker, al terminar cada resumen
(Paso 12.4).

Un cuerpo que no cumple el contrato se rechaza con 422 sin tocar el resumen: la toma sigue abierta
hasta que llegue una devolución válida o se cumpla el plazo. Si llegó una versión nueva del Markdown
mientras el worker resumía, el resumen se guarda igual, en su versión, como historial.
*/
router.post('/resumen/devolver/:id_resumen', async (req, res) => {
  const idTexto = req.params.id_resumen;
  const idResumen = Number(idTexto);
  const cuerpo = req.body;

  if (!/^[1-9][0-9]{0,9}$/.test(idTexto) || idResumen > ID_RESUMEN_MAXIMO) {
    return responderError(res, 400, 'El identificador del resumen no es válido.');
  }
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return responderError(res, 400, 'El cuerpo debe ser un objeto JSON, con Content-Type: application/json.');
  }
  const intento = cuerpo.intento;
  if (!Number.isInteger(intento) || intento < 1) {
    return responderError(res, 400, 'Falta el intento de la toma, o no es un entero positivo.');
  }

  try {
    const resumen = await examenes.obtenerResumenParaWorker({ idResumen });
    if (!resumen) {
      return responderError(res, 404, 'Resumen no encontrado.');
    }
    if (!examenes.tomaResumenVigente(resumen, intento)) {
      console.warn(`Resumen: examen ${resumen.id_examen}, resumen ${idResumen}, devolución del intento ${intento} rechazada: la toma no está vigente.`);
      return responderError(res, 409, TOMA_NO_VIGENTE);
    }

    const respuesta = leerDevolucionResumen(cuerpo);
    if (respuesta.invalida) {
      console.warn(`Resumen: examen ${resumen.id_examen}, resumen ${idResumen}, devolución del intento ${intento} rechazada: no cumple el contrato.`);
      return responderError(res, 422, respuesta.invalida);
    }

    const estado = await despachador.guardarResumen({ idResumen, intento }, respuesta);
    const final = await examenes.obtenerResumenParaWorker({ idResumen });

    // Nada se cerró: o la liberó el plazo entre la consulta y el guardado, o la base no respondió
    // ni para registrar la falla y la toma sigue abierta.
    if (estado === null) {
      if (final && examenes.tomaResumenVigente(final, intento)) {
        return responderError(res, 500, 'No se pudo guardar la devolución. La toma sigue abierta: reintente la devolución.');
      }
      return responderError(res, 409, TOMA_NO_VIGENTE);
    }

    registrarDevolucionResumen(resumen, intento, respuesta, estado);
    const datosResumen = { id_resumen: idResumen, estado };

    // La base no aceptó lo devuelto y guardarResumen() lo cerró como guardado_fallido.
    if (final?.codigo_falla === CODIGO_GUARDADO_FALLIDO && respuesta.error?.codigo !== CODIGO_GUARDADO_FALLIDO) {
      return res.status(500).json({
        status: 'error',
        mensaje: 'No se pudo guardar el resumen. La toma quedó cerrada como una falla.',
        resumen: datosResumen
      });
    }

    let mensaje = 'Resumen guardado.';
    if (respuesta.error) {
      mensaje = estado === examenes.ESTADO_RESUMEN.EN_COLA
        ? 'Falla registrada. El resumen sigue en la cola.'
        : 'Falla registrada. El resumen queda sin generar: se agotaron los intentos o la falla no se reintenta.';
    }

    return res.status(200).json({ status: 'ok', mensaje, resumen: datosResumen });
  } catch (error) {
    return responderErrorBase(res, error, 'guardar la devolución del resumen', 'Resumen');
  }
});

/*
07. POST Toma el pedido de resumen del paciente más antiguo y entrega la ficha con que se escribe.
El pedido pasa a en_curso. Los exámenes van primero: si hay relecturas de la GPU o resúmenes de
exámenes en espera o en curso, responde trabajo: null sin tomar nada, igual que con la cola vacía.
Caso de uso: el proceso local del resumen del paciente, cada 30 s, cuando está libre (Paso 3 de
propuesta-resumen-paciente.md).

Antes de revisar los turnos, encola las citas de la ventana (encolarResumenesCitas, Paso 6): así la
cita recibe su pedido a tiempo aunque los exámenes atrasen el resumen, y la ficha sale con esa cita.
No hace falta un cron, porque el proceso local llama cada 30 s; con el PC apagado las citas no se
encolan, y al encenderlo entran solo las que sigan en la ventana. Lo que encola no va en la
respuesta.

La ficha la arma la base al tomar (fn_ficha_paciente), con los datos de ese momento; no se guarda
ni va al log, porque trae datos clínicos. Si la base no puede armarla, cierra el pedido como
error_ficha y la toma responde como con la cola vacía.
*/
router.post('/resumen_paciente/tomar', async (req, res) => {
  // Fuera del try: no lanza, y si falla, la toma sigue con los pedidos que ya están en la cola.
  await encolarResumenesCitas();

  try {
    const [gpu, resumenes] = await Promise.all([examenes.contarColaGpu(), examenes.contarColaResumen()]);
    if (gpu.en_espera + gpu.procesando + resumenes.en_espera + resumenes.en_curso > 0) {
      return res.status(200).json({
        status: 'ok',
        mensaje: 'Hay relecturas o resúmenes de exámenes pendientes: los exámenes van primero.',
        trabajo: null
      });
    }

    const { rows } = await pool.query('SELECT * FROM fn_tomar_resumen_paciente();');
    const tomado = rows[0];
    if (!tomado) {
      return res.status(200).json({ status: 'ok', mensaje: 'No hay resúmenes de pacientes en la cola.', trabajo: null });
    }

    console.log(`Resumen del paciente: pedido ${tomado.id_paciente_resumen}, tomado por el proceso local.`);

    return res.status(200).json({
      status: 'ok',
      trabajo: { id_paciente_resumen: tomado.id_paciente_resumen, ficha: tomado.ficha }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'tomar un resumen del paciente', 'Resumen del paciente');
  }
});

/*
08. POST Devuelve el texto o la falla de un pedido de resumen del paciente en curso. Guarda con
fn_devolver_resumen_paciente: con el texto queda listo; con la falla, fallido. Caso de uso: el
proceso local, al terminar cada resumen (Paso 3).

Un cuerpo que no cumple el contrato se rechaza con 422 sin tocar el pedido, que sigue en curso
hasta que llegue una devolución válida. 409 si el pedido no existe o ya no está en curso: se
devolvió antes, o la base lo cerró como tiempo_agotado porque se volvió a pedir. Un CHECK de la
base (23514) responde 400; con las reglas de leerDevolucionResumenPaciente() no debería ocurrir.
*/
router.post('/resumen_paciente/devolver/:id_paciente_resumen', async (req, res) => {
  const idTexto = req.params.id_paciente_resumen;
  const idPedido = Number(idTexto);
  const cuerpo = req.body;

  if (!/^[1-9][0-9]{0,9}$/.test(idTexto) || idPedido > ID_RESUMEN_MAXIMO) {
    return responderError(res, 400, 'El identificador del pedido no es válido.');
  }
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
    return responderError(res, 400, 'El cuerpo debe ser un objeto JSON, con Content-Type: application/json.');
  }

  const respuesta = leerDevolucionResumenPaciente(cuerpo);
  if (respuesta.invalida) {
    console.warn(`Resumen del paciente: pedido ${idPedido}, devolución rechazada: no cumple el contrato.`);
    return responderError(res, 422, respuesta.invalida);
  }

  try {
    const { rows } = await pool.query(
      'SELECT * FROM fn_devolver_resumen_paciente($1, $2, $3, $4, $5, $6);',
      [
        idPedido,
        respuesta.texto ?? null,
        respuesta.error?.codigo ?? null,
        respuesta.error?.mensaje ?? null,
        respuesta.modelo,
        respuesta.versionPrompt
      ]
    );
    const devuelto = rows[0];
    if (!devuelto) {
      console.warn(`Resumen del paciente: pedido ${idPedido}, devolución rechazada: no está en curso.`);
      return responderError(res, 409, PEDIDO_NO_EN_CURSO);
    }

    registrarDevolucionResumenPaciente(idPedido, respuesta, devuelto.estado);
    return res.status(200).json({
      status: 'ok',
      mensaje: respuesta.error ? 'Falla registrada.' : 'Resumen guardado.',
      resumen: { id_paciente_resumen: devuelto.id_paciente_resumen, estado: devuelto.estado }
    });
  } catch (error) {
    // Del CHECK se registra solo su nombre: el detail trae la fila, con el texto.
    if (error?.code === '23514') {
      console.warn(`Resumen del paciente: pedido ${idPedido}, la base rechazó la devolución (${error.constraint || 'CHECK'}).`);
      return responderError(res, 400, 'La base rechazó la devolución: no cumple sus reglas.');
    }
    return responderErrorBase(res, error, 'guardar la devolución del resumen del paciente', 'Resumen del paciente');
  }
});

// Cualquier otra ruta de este prefijo.
router.use((req, res) => responderError(res, 404, 'Ruta no encontrada.'));

/*
Errores del parser del cuerpo, en JSON como el resto de las respuestas. No se registra el error
completo: puede traer parte del cuerpo.
*/
router.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return responderError(res, 413, `El cuerpo supera el máximo de ${LIMITE_CUERPO}.`);
  }
  if (error?.type === 'entity.parse.failed') {
    return responderError(res, 400, 'El cuerpo no es JSON válido.');
  }
  if (error?.status >= 400 && error?.status < 500) {
    return responderError(res, error.status, 'La petición no se pudo leer.');
  }
  console.error('Lector GPU: error inesperado:', error?.code || error?.type || '', error?.message || '');
  return responderError(res, 500, 'Error del servidor.');
});

module.exports = router;
