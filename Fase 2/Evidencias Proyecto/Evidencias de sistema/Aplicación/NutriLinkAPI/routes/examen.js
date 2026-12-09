const express = require('express');
const crypto = require('node:crypto');
const router = express.Router();

const { verificarToken, verificarRol } = require('../middlewares/auth.js');
const { verificarAccesoPaciente } = require('../middlewares/acceso.js');
const examenes = require('../db/examenes.js');
const almacenamiento = require('../storage/urlsFirmadas.js');
const despachador = require('../lector/despachador.js');
const {
  esUuidValido,
  construirClaveObjeto,
  validarMetadatosSubida,
  normalizarPaginacion,
  TAMANO_MAXIMO_MB,
  TAMANO_MAXIMO_BYTES
} = require('../utils/examenes.js');
const { detectarTipo } = require('../utils/tiposArchivo.js');

/*
Endpoints del módulo de exámenes médicos.

El archivo nunca pasa por este servidor: el cliente pide una URL firmada, sube directo al
almacenamiento y después confirma acá, que es cuando se guardan el tamaño y el hash reales.

Este router solo orquesta. El SQL está en db/examenes.js; todo lo que habla con el
almacenamiento, en storage/urlsFirmadas.js, y el procesamiento del lector de exámenes corre
en segundo plano, en lector/despachador.js.

Endpoints
01. GET    /tipos                                     Catálogo de tipos de examen
02. POST   /solicitar_subida/:id_paciente             Registra el examen y entrega la URL de subida
03. POST   /confirmar_subida/:id_paciente/:uuid       Verifica el archivo subido y lo confirma
04. GET    /solicitar_descarga/:id_paciente/:uuid     Entrega la URL de descarga
05. GET    /listar/:id_paciente                       Exámenes del paciente, sin los eliminados
06. DELETE /eliminar/:id_paciente/:uuid               Borrado lógico
07. POST   /procesar/:id_paciente/:uuid               Pide convertir el examen a Markdown (lo encola)
08. GET    /markdown/:id_paciente/:uuid               Estado del procesamiento y Markdown vigente
09. POST   /pedir_gpu/:id_paciente/:uuid              Pide releer el examen con la GPU (lo marca)
10. GET    /modo_automatico                           Si las subidas confirmadas se encolan solas
11. GET    /resumen/:id_paciente/:uuid                Resumen de la versión vigente, con su situación
*/

const { ESTADO, ESTADO_OCR } = examenes;

// Lista blanca: solo estas son atenciones. 'Vinculado' es un registro de relación, no una cita.
const ESTADOS_CITA_PERMITIDOS = ['Reservada', 'Completada'];

// El id del paciente viaja en la ruta en todos los endpoints, para verificar el acceso
// antes de tocar la base.
const accesoAlPaciente = [
  verificarToken,
  verificarRol('paciente', 'nutricionista'),
  verificarAccesoPaciente([['params', 'id_paciente']])
];

// Procesar es una acción del nutricionista vinculado al paciente: el paciente no la tiene.
const nutricionistaDelPaciente = [
  verificarToken,
  verificarRol('nutricionista'),
  verificarAccesoPaciente([['params', 'id_paciente']])
];

function responderError(res, codigo, mensaje) {
  return res.status(codigo).json({ status: 'error', mensaje });
}

// Los errores del SDK de almacenamiento traen $metadata; los de PostgreSQL, un código SQLSTATE.
const esErrorDeAlmacenamiento = (error) => error?.$metadata !== undefined;

/*
Traduce los errores de la base por su código, no por el texto del mensaje: así un cambio de
redacción en PostgreSQL no cambia la respuesta HTTP. El mensaje de pg no contiene URLs
firmadas, así que se puede registrar.
*/
function responderErrorBase(res, error, contexto) {
  console.error(`Error al ${contexto}:`, error?.code || '', error?.message || error);

  switch (error?.code) {
    case '23503':
      return responderError(res, 404, 'Un dato relacionado no existe: revise el tipo de examen o la cita.');
    case '23505':
      return responderError(res, 409, 'El examen ya existe.');
    case '23514':
      return responderError(res, 400, 'Los datos no cumplen las reglas del examen.');
    case '22P02':
    case '22007':
    case '22008':
      return responderError(res, 400, 'Algún dato tiene un formato inválido.');
    default:
      return responderError(res, 500, 'Error del servidor.');
  }
}

// Quién sube sale del token, nunca del body. Siempre queda exactamente una de las dos columnas:
// el CHECK de la base es <= 1, así que el "exactamente una" lo garantiza este punto.
function cargadorDesdeToken(usuario) {
  if (usuario.rol === 'nutricionista') {
    return { idNutricionistaCarga: usuario.id_nutricionista, idPacienteCarga: null };
  }
  return { idNutricionistaCarga: null, idPacienteCarga: usuario.id_paciente };
}

/*
Solo quien subió el examen puede eliminarlo. Es un registro clínico: aunque el borrado sea
lógico, desde la interfaz desaparece para los dos, así que ni el paciente ni el nutricionista
pueden ocultarle al otro un examen que no subieron.

Consecuencia aceptada: si se elimina al nutricionista que lo subió, su id se conserva en el
examen (la columna no tiene clave foránea, ver migración 03), pero como ya no puede iniciar
sesión, en la práctica nadie más puede borrarlo.
*/
function puedeEliminar(usuario, examen) {
  if (usuario.rol === 'nutricionista') {
    return examen.id_nutricionista_carga !== null &&
      Number(examen.id_nutricionista_carga) === Number(usuario.id_nutricionista);
  }
  if (usuario.rol === 'paciente') {
    return examen.id_paciente_carga !== null &&
      Number(examen.id_paciente_carga) === Number(usuario.id_paciente);
  }
  return false;
}

/*
Rechaza un archivo que no pasó la validación: la fila queda en error y el archivo se borra
del almacenamiento en el momento, para que no quede guardado algo que no se aceptó.

Si el borrado falla, ya quedó registrado (sin la URL) y se responde igual: el archivo
huérfano lo limpia el job de mantenimiento de la Fase 7.
*/
async function rechazarArchivo(res, examen, mensaje) {
  await examenes.marcarExamenEnError({ idExamen: examen.id_examen });
  await almacenamiento.eliminarObjeto({ clave: examen.clave_objeto }).catch(() => {});
  return responderError(res, 422, mensaje);
}

function responderConfirmado(res, examen) {
  return res.status(200).json({
    status: 'ok',
    mensaje: 'Examen confirmado.',
    examen: {
      uuid_examen: examen.uuid_examen,
      tipo_mime: examen.tipo_mime,
      tamano_bytes: examen.tamano_bytes,
      hash_sha256: examen.hash_sha256,
      estado_archivo: ESTADO.CONFIRMADO
    }
  });
}

// 202: el examen queda en la cola y el Procesador trabaja después, en segundo plano.
function responderEnCola(res, examen, mensaje) {
  return res.status(202).json({
    status: 'ok',
    mensaje,
    examen: {
      uuid_examen: examen.uuid_examen,
      estado_ocr: ESTADO_OCR.PENDIENTE,
      en_cola: true,
      fecha_encolado: examen.fecha_encolado
    }
  });
}

// 202: la marca queda puesta y el worker de la GPU toma el examen después, cuando el PC está encendido.
function responderMarcadoGpu(res, examen, mensaje) {
  return res.status(202).json({
    status: 'ok',
    mensaje,
    examen: {
      uuid_examen: examen.uuid_examen,
      estado_ocr: examen.estado_ocr,
      requiere_gpu: true,
      fecha_solicitud_gpu: examen.fecha_solicitud_gpu
    }
  });
}

/*
Modo automático: con la opción encendida, una subida recién confirmada entra sola a la cola,
como si alguien hubiera apretado "Procesar". Lo enciende y apaga Patricio en la base.

Nunca hace fallar la confirmación: si no se puede leer el modo o encolar, el examen queda a
pedido, con "Procesar" disponible, y en el log queda solo el código del error.
*/
async function encolarSiModoAutomatico(idExamen) {
  try {
    const { activo } = await examenes.obtenerModoAutomatico();
    if (!activo) return;

    if (await examenes.encolar({ idExamen })) {
      console.log(`Lector: examen ${idExamen} encolado por el modo automático.`);
      despachador.despertar();
    }
  } catch (error) {
    console.error(`Lector: examen ${idExamen}, no se pudo encolar por el modo automático:`, error?.code || '', error?.message || error);
  }
}

// 01. GET Catálogo de tipos de examen, para poblar el formulario
router.get('/tipos', verificarToken, async (req, res) => {
  try {
    const tipos = await examenes.listarTiposExamen();
    return res.status(200).json({ status: 'ok', tipos });
  } catch (error) {
    return responderErrorBase(res, error, 'listar los tipos de examen');
  }
});

// 02. POST Registra el examen en estado pendiente y entrega la URL para subir el archivo
router.post('/solicitar_subida/:id_paciente', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;

  const { error: errorValidacion, datos } = validarMetadatosSubida(req.body);
  if (errorValidacion) {
    return responderError(res, 400, errorValidacion);
  }

  try {
    if (datos.idTipoExamen !== null && !(await examenes.existeTipoExamen(datos.idTipoExamen))) {
      return responderError(res, 404, 'El tipo de examen no existe.');
    }

    /*
    La cita puede ser de cualquier nutricionista del paciente: el examen la referencia como
    procedencia, pero no le pertenece. Si no corresponde vincularlo, se sube sin cita.
    */
    if (datos.idNutricionistaCita !== null) {
      const estadoCita = await examenes.obtenerEstadoCita({
        idPaciente,
        idNutricionistaCita: datos.idNutricionistaCita,
        fechaHoraCita: datos.fechaHoraCita
      });

      if (estadoCita === null) {
        return responderError(res, 404, 'La cita no existe para este paciente.');
      }
      if (!ESTADOS_CITA_PERMITIDOS.includes(estadoCita)) {
        return responderError(
          res,
          409,
          `Solo se puede vincular a una cita reservada o completada. Esta cita está "${estadoCita}".`
        );
      }
    }

    // El uuid se genera acá porque la clave del objeto se construye con él antes de insertar.
    const uuid = crypto.randomUUID();
    const claveObjeto = construirClaveObjeto(idPaciente, uuid, datos.extension);

    const examen = await examenes.crearExamenPendiente({
      ...datos,
      ...cargadorDesdeToken(req.usuario),
      idPaciente,
      uuid,
      claveObjeto,
      bucket: almacenamiento.BUCKET
    });

    /*
    Primero se inserta y después se firma. Si la firma falla, queda una fila en error sin
    objeto, que es inofensiva. Al revés habría una URL válida para una clave sin metadatos.
    */
    let subida;
    try {
      subida = await almacenamiento.firmarSubida({
        clave: claveObjeto,
        tipoMime: datos.tipoMime,
        tamanoBytes: datos.tamanoBytes
      });
    } catch (errorFirma) {
      almacenamiento.registrarErrorAlmacenamiento('firmar la subida', errorFirma);
      await examenes.marcarExamenEnError({ idExamen: examen.id_examen }).catch(() => {});
      return responderError(res, 502, 'No se pudo preparar la subida. Intente nuevamente.');
    }

    return res.status(201).json({
      status: 'ok',
      mensaje: 'Examen registrado. Suba el archivo con la URL entregada y luego confirme la subida.',
      examen: {
        uuid_examen: examen.uuid_examen,
        estado_archivo: ESTADO.PENDIENTE,
        fecha_carga: examen.fecha_carga
      },
      subida: {
        url: subida.url,
        metodo: 'PUT',
        expira_en_segundos: subida.expiraEnSegundos,
        encabezados: subida.encabezados
      }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'solicitar la subida');
  }
});

// 03. POST Verifica que el archivo esté en el almacenamiento y confirma el examen
router.post('/confirmar_subida/:id_paciente/:uuid_examen', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    // Los clientes reintentan: confirmar dos veces no es un error.
    if (examen.estado_archivo === ESTADO.CONFIRMADO) {
      return responderConfirmado(res, examen);
    }
    if (examen.estado_archivo === ESTADO.ERROR) {
      return responderError(res, 409, 'El examen quedó en error. Solicite una subida nueva.');
    }

    const objeto = await almacenamiento.obtenerMetadatosObjeto({ clave: examen.clave_objeto });

    // La fila sigue pendiente: la subida puede estar en curso y la URL seguir vigente.
    if (!objeto.existe) {
      return responderError(
        res,
        409,
        'El archivo todavía no está en el almacenamiento. Súbalo con la URL entregada y vuelva a confirmar.'
      );
    }

    // El tamaño real se comprueba antes de leer el archivo, para que la lectura siempre esté acotada.
    if (!(objeto.tamanoBytes > 0)) {
      return rechazarArchivo(res, examen, 'El archivo subido está vacío. Solicite una subida nueva.');
    }
    if (objeto.tamanoBytes > TAMANO_MAXIMO_BYTES) {
      return rechazarArchivo(
        res,
        examen,
        `El archivo supera el tamaño máximo de ${TAMANO_MAXIMO_MB} MB. Solicite una subida nueva.`
      );
    }

    const { hash, cabecera } = await almacenamiento.leerHashYCabecera({ clave: examen.clave_objeto });

    // El tipo se decide por el contenido: ni la extensión ni el tipo declarado son confiables.
    const { tipo, motivo } = detectarTipo(cabecera);
    if (!tipo) {
      return rechazarArchivo(res, examen, `${motivo} Solicite una subida nueva.`);
    }

    // Se guarda el tipo detectado, aunque difiera del declarado: si ambos están permitidos,
    // la diferencia es solo un nombre mal puesto.
    const confirmado = await examenes.confirmarExamen({
      idExamen: examen.id_examen,
      tamanoBytes: objeto.tamanoBytes,
      hashSha256: hash,
      tipoMime: tipo.mime
    });

    // Otra confirmación simultánea ganó: se responde con el estado que quedó.
    if (!confirmado) {
      const actual = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
      if (actual?.estado_archivo === ESTADO.CONFIRMADO) {
        return responderConfirmado(res, actual);
      }
      return responderError(res, 409, 'El examen cambió de estado durante la confirmación.');
    }

    // Solo una confirmación nueva: las repetidas y la que perdió la carrera ya respondieron arriba.
    await encolarSiModoAutomatico(examen.id_examen);

    return responderConfirmado(res, { ...examen, ...confirmado });
  } catch (error) {
    // Los errores de almacenamiento ya se registraron sin la URL en urlsFirmadas.js.
    if (esErrorDeAlmacenamiento(error)) {
      return responderError(res, 502, 'No se pudo verificar el archivo en el almacenamiento.');
    }
    return responderErrorBase(res, error, 'confirmar la subida');
  }
});

// 04. GET Entrega la URL para descargar un examen confirmado
router.get('/solicitar_descarga/:id_paciente/:uuid_examen', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    // No se firma la lectura de algo que no está confirmado.
    if (examen.estado_archivo !== ESTADO.CONFIRMADO) {
      return responderError(res, 409, 'El examen todavía no está disponible para descargar.');
    }

    let descarga;
    try {
      descarga = await almacenamiento.firmarDescarga({
        clave: examen.clave_objeto,
        tipoMime: examen.tipo_mime,
        nombreOriginal: examen.nombre_original
      });
    } catch (errorFirma) {
      almacenamiento.registrarErrorAlmacenamiento('firmar la descarga', errorFirma);
      return responderError(res, 502, 'No se pudo preparar la descarga. Intente nuevamente.');
    }

    return res.status(200).json({
      status: 'ok',
      descarga: {
        url: descarga.url,
        expira_en_segundos: descarga.expiraEnSegundos,
        nombre_original: examen.nombre_original,
        tipo_mime: examen.tipo_mime
      }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'solicitar la descarga');
  }
});

// 05. GET Exámenes del paciente, sin los eliminados, del más reciente al más antiguo
router.get('/listar/:id_paciente', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const { limite, desplazamiento } = normalizarPaginacion(req.query);

  try {
    const lista = await examenes.listarExamenesPaciente({ idPaciente, limite, desplazamiento });
    return res.status(200).json({ status: 'ok', examenes: lista, limite, desplazamiento });
  } catch (error) {
    return responderErrorBase(res, error, 'listar los exámenes');
  }
});

// 06. DELETE Borrado lógico: el examen deja de mostrarse, pero la fila y el archivo se conservan
router.delete('/eliminar/:id_paciente/:uuid_examen', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    if (!puedeEliminar(req.usuario, examen)) {
      return responderError(res, 403, 'Solo quien subió el examen puede eliminarlo.');
    }

    const eliminado = await examenes.eliminarExamen({ idExamen: examen.id_examen });
    if (!eliminado) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    return res.status(200).json({
      status: 'ok',
      mensaje: 'Examen eliminado.',
      examen: eliminado
    });
  } catch (error) {
    return responderErrorBase(res, error, 'eliminar el examen');
  }
});

/*
07. POST Pide convertir el examen a Markdown: lo pone en la cola del lector y responde sin
esperar al Procesador. Caso de uso: botón "Procesar" de la página de exámenes en la Web.
*/
router.post('/procesar/:id_paciente/:uuid_examen', nutricionistaDelPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    // Pedirlo dos veces no es un error, y no le reinicia el lugar en la cola.
    if (examenes.estaEnCola(examen)) {
      despachador.despertar();
      return responderEnCola(res, examen, 'El examen ya estaba en cola.');
    }

    if (examen.estado_archivo !== ESTADO.CONFIRMADO) {
      return responderError(res, 409, 'El archivo del examen todavía no está confirmado.');
    }
    if (!examenes.puedeEncolar(examen)) {
      return responderError(res, 409, `No se puede procesar un examen en estado "${examen.descripcion_estado_ocr}".`);
    }

    const encolado = await examenes.encolar({ idExamen: examen.id_examen });

    // Cambió de estado entre la consulta y el UPDATE, por ejemplo por otro pedido simultáneo.
    if (!encolado) {
      const actual = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
      if (actual && examenes.estaEnCola(actual)) {
        return responderEnCola(res, actual, 'El examen ya estaba en cola.');
      }
      return responderError(res, 409, 'El examen cambió de estado. Vuelva a consultarlo.');
    }

    despachador.despertar();
    return responderEnCola(res, { ...examen, ...encolado }, 'Examen en cola para procesar.');
  } catch (error) {
    return responderErrorBase(res, error, 'pedir el procesamiento del examen');
  }
});

/*
08. GET Estado del procesamiento y versión vigente del Markdown, con su aviso de calidad.
Caso de uso: la página de exámenes de la Web, para el nutricionista; la consulta cada pocos
segundos mientras el examen está en cola o procesando. El paciente tiene el mismo acceso que
a la descarga del original, pero ningún cliente suyo la usa todavía.
*/
router.get('/markdown/:id_paciente/:uuid_examen', accesoAlPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    const version = await examenes.obtenerVersionVigente({ idExamen: examen.id_examen });
    const esNutricionista = req.usuario.rol === 'nutricionista';

    return res.status(200).json({
      status: 'ok',
      procesamiento: {
        estado: { codigo: examen.estado_ocr, descripcion: examen.descripcion_estado_ocr },
        en_cola: examenes.estaEnCola(examen),
        intentos: examen.intentos_procesamiento,
        ultimo_error: examen.ultimo_error,
        fecha_encolado: examen.fecha_encolado,
        fecha_inicio_procesamiento: examen.fecha_inicio_procesamiento,
        fecha_fin_procesamiento: examen.fecha_fin_procesamiento,
        requiere_gpu: examen.requiere_gpu,
        fecha_solicitud_gpu: examen.fecha_solicitud_gpu,
        // Así la Web decide qué botones muestra sin repetir las reglas.
        acciones: {
          procesar: esNutricionista && examenes.puedeEncolar(examen),
          pedir_gpu: esNutricionista && examenes.puedePedirGpu(examen, version)
        }
      },
      version_vigente: version && {
        numero_version: version.numero_version,
        markdown: version.contenido_markdown,
        tipo_documento: version.tipo_documento,
        ruta: version.ruta,
        calidad: version.calidad,
        motor: version.motor,
        fecha_creacion: version.fecha_creacion,
        aviso: { codigo: version.aviso, descripcion: version.texto_aviso }
      }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'consultar el Markdown del examen');
  }
});

/*
09. POST Pide releer el examen con la GPU: le pone la marca "requiere GPU" y responde sin
esperar. No llama a nadie: el worker de la GPU, en el PC, toma los exámenes marcados cuando está
encendido (pasos 9 y 10). Caso de uso: botón "Pedir GPU" de la página de exámenes en la Web,
visible según acciones.pedir_gpu de /markdown (Paso 8).
*/
router.post('/pedir_gpu/:id_paciente/:uuid_examen', nutricionistaDelPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    // Pedirla dos veces no es un error, y no le cambia la fecha ni su lugar en la cola de la GPU.
    // Un provisorio llega acá: ya lo marcó el control de calidad.
    if (examen.requiere_gpu) {
      return responderMarcadoGpu(res, examen, 'El examen ya estaba marcado para releer con GPU.');
    }

    if (examen.estado_archivo !== ESTADO.CONFIRMADO) {
      return responderError(res, 409, 'El archivo del examen todavía no está confirmado.');
    }

    const version = await examenes.obtenerVersionVigente({ idExamen: examen.id_examen });
    if (!examenes.puedePedirGpu(examen, version)) {
      // En listo y calidad_baja, lo único que lo impide es que la versión vigente ya sea de la GPU:
      // repetir la relectura daría el mismo resultado.
      if (examen.estado_ocr === ESTADO_OCR.LISTO || examen.estado_ocr === ESTADO_OCR.CALIDAD_BAJA) {
        return responderError(res, 409, 'La versión vigente ya fue releída con GPU.');
      }
      return responderError(res, 409, `No se puede pedir la GPU para un examen en estado "${examen.descripcion_estado_ocr}".`);
    }

    const marcado = await examenes.pedirGpu({ idExamen: examen.id_examen });

    // Cambió entre la consulta y el UPDATE, por ejemplo por otro pedido simultáneo.
    if (!marcado) {
      const actual = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
      if (actual?.requiere_gpu) {
        return responderMarcadoGpu(res, actual, 'El examen ya estaba marcado para releer con GPU.');
      }
      return responderError(res, 409, 'El examen cambió de estado. Vuelva a consultarlo.');
    }

    return responderMarcadoGpu(res, { ...examen, ...marcado }, 'Examen marcado para releer con GPU.');
  } catch (error) {
    return responderErrorBase(res, error, 'pedir la GPU para el examen');
  }
});

/*
10. GET Si el modo automático está encendido: con él, cada subida confirmada entra sola a la
cola. Solo se lee; se enciende y apaga en la base. Caso de uso: un indicador de solo lectura en
la página de exámenes de la Web, para que el nutricionista entienda por qué un examen recién
subido aparece en cola (Paso 8).
*/
router.get('/modo_automatico', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  try {
    const modo = await examenes.obtenerModoAutomatico();
    return res.status(200).json({ status: 'ok', modo_automatico: modo });
  } catch (error) {
    return responderErrorBase(res, error, 'consultar el modo automático');
  }
});

/*
11. GET Resumen de la versión vigente del Markdown, hecho por el LLM del PC (Paso 12), con su
situación: lo que ve el nutricionista según el estado del examen, la marca y el resumen (ver
situacionResumen en db/examenes.js), para que la Web no repita las reglas. Trae también la versión
y su aviso, para que la Web compruebe que es la misma de /markdown y diga si es de calidad baja.

Caso de uso: la página de exámenes de la Web, para el nutricionista, al abrir un examen y mientras
el resumen está en cola o en curso (Paso 12.5). Va aparte de /markdown para que ese seguimiento no
vuelva a bajar el Markdown. Solo el nutricionista vinculado: la app del paciente no muestra el
resumen, por el mismo criterio por el que no muestra el Markdown (Paso 11).
*/
router.get('/resumen/:id_paciente/:uuid_examen', nutricionistaDelPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;
  const uuid = req.params.uuid_examen;

  if (!esUuidValido(uuid)) {
    return responderError(res, 400, 'El identificador del examen no es válido.');
  }

  try {
    const examen = await examenes.obtenerExamenPorUuid({ idPaciente, uuid });
    if (!examen) {
      return responderError(res, 404, 'Examen no encontrado.');
    }

    const vigente = await examenes.obtenerResumenVigente({ idExamen: examen.id_examen });
    const conEstado = Boolean(vigente?.estado_resumen);

    return res.status(200).json({
      status: 'ok',
      resumen: {
        situacion: examenes.situacionResumen(examen, vigente),
        numero_version: vigente?.numero_version ?? null,
        aviso: vigente ? { codigo: vigente.aviso, descripcion: vigente.texto_aviso } : null,
        estado: conEstado ? { codigo: vigente.estado_resumen, descripcion: vigente.texto_estado_resumen } : null,
        texto: vigente?.texto ?? null,
        modelo: vigente?.modelo ?? null,
        version_prompt: vigente?.version_prompt ?? null,
        intentos: conEstado ? vigente.intentos : null,
        fecha_encolado: vigente?.fecha_encolado ?? null,
        fecha_inicio: vigente?.fecha_inicio ?? null,
        fecha_fin: vigente?.fecha_fin ?? null,
        // Con en_cola, la falla es la de un intento que se va a reintentar.
        falla: vigente?.codigo_falla ? { codigo: vigente.codigo_falla, mensaje: vigente.mensaje_falla } : null
      }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'consultar el resumen del examen');
  }
});

module.exports = router;
