const examenes = require('../db/examenes.js');
const almacenamiento = require('../storage/urlsFirmadas.js');
const procesador = require('./procesador.js');

/*
Procesa la cola del lector de exámenes en segundo plano, dentro del mismo proceso de la API.

El endpoint que pide procesar solo encola y llama a despertar(): la respuesta no espera al
Procesador, que con Docling y el arranque en frío puede tardar minutos. El despachador toma
los exámenes de a uno, porque el Procesador corre un solo proceso; firma una URL de descarga
nueva en cada intento, llama al Procesador y guarda lo que responda.

Además revisa la cola al arrancar y cada 30 s: libera las tomas colgadas y toma lo que haya
quedado pendiente, como lo que encoló otra instancia de la API o lo que quedó a medias por un
reinicio. Sin PROCESADOR_URL, la instancia solo libera tomas colgadas.

El worker del PC, que relee con la GPU y resume con el LLM, toma sus trabajos por los endpoints de
routes/workerGpu.js. Acá viven sus plazos, el guardado de lo que devuelve y la liberación de sus
tomas colgadas, en la misma revisión periódica.

El log lleva una línea por intento y nunca la URL firmada ni el Markdown, que son datos de
salud. De los errores de PostgreSQL se registran el código y el mensaje, nunca el detail,
que puede traer la fila completa.
*/

// Cada cuánto se revisa la cola, además de cada vez que alguien encola.
const INTERVALO_REVISION_MS = 30_000;

// Plazo para dar por colgada una toma. Tiene que superar el tiempo máximo de la llamada al
// Procesador (120 s, en lector/procesador.js) más lo que tarda guardar el resultado. El caso
// típico es un despliegue de la API a mitad de una conversión.
const PLAZO_TOMA_COLGADA_MIN = 5;

// Plazo propio de las tomas del worker de la GPU, que corre en el PC: es más lento que el
// Procesador de Railway y puede apagarse a mitad de una relectura. El worker lo recibe en /tomar
// (plazo_minutos) y corta su relectura 3 min antes; pasado el plazo, su resultado se rechaza.
// Calibrado con los tiempos del Paso 10: un PDF de 30 páginas, el máximo, tarda 12,1 min, así que
// el corte a los 22 deja ~1,8 veces lo medido. El costo: si el PC se apaga a mitad de una
// relectura, el examen queda en procesando hasta este plazo antes de volver a su cola.
const PLAZO_TOMA_COLGADA_GPU_MIN = 25;

// Plazo de las tomas del resumen, que también hace el worker del PC. Un resumen con Qwen3 8B tarda
// de 2 a 7 s, el doble con el reintento de la validación, más ~37 s la primera vez que el modelo se
// carga desde el disco (nota del Paso 12.1): 5 min sobran. El worker lo recibe en /resumen/tomar
// (plazo_minutos); pasado el plazo, su resumen se rechaza.
const PLAZO_TOMA_COLGADA_RESUMEN_MIN = 5;

// Intentos de un resumen, como los del lector (MAX_INTENTOS en db/examenes.js): cada toma suma uno,
// y una falla reintentable o una toma colgada vuelve a la cola mientras queden.
const MAX_INTENTOS_RESUMEN = 3;

// Pausa antes de volver a tomar un examen que falló con un error reintentable. Alcanza para que
// Railway despierte al Procesador (0,6 a 2 s) o lo reinicie si se cayó (nota del Paso 6).
const PAUSA_REINTENTO_MS = 15_000;

let enCurso = false;
let otraVuelta = false;
let revisando = false;

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

/*
Vacía la cola si esta instancia procesa y no lo está haciendo ya. Si ya está trabajando,
deja anotada otra vuelta, para que un examen encolado mientras tanto no espere a la próxima
revisión; la revisión periódica cubre cualquier carrera que quede.
*/
function despertar() {
  if (!procesador.configurado) return;

  if (enCurso) {
    otraVuelta = true;
    return;
  }

  enCurso = true;
  vaciarCola()
    .catch((error) => {
      console.error('Lector: error al recorrer la cola:', error?.code || '', error?.message || error);
    })
    .finally(() => {
      enCurso = false;
    });
}

async function vaciarCola() {
  do {
    otraVuelta = false;

    let examen;
    while ((examen = await examenes.tomarSiguiente())) {
      const estado = await procesarExamen(examen);

      // Volvió a la cola para reintentar: se espera antes de tomarlo de nuevo.
      if (estado === examenes.ESTADO_OCR.PENDIENTE) {
        await esperar(PAUSA_REINTENTO_MS);
      }
    }
  } while (otraVuelta);
}

// Un intento: URL de descarga nueva, llamada al Procesador y guardado. Devuelve el estado final.
async function procesarExamen(examen) {
  const inicio = Date.now();
  let respuesta;

  try {
    const { url } = await almacenamiento.firmarDescarga({
      clave: examen.clave_objeto,
      tipoMime: examen.tipo_mime
    });
    respuesta = await procesador.procesar({ url, idExamen: examen.id_examen, mime: examen.tipo_mime });
  } catch (error) {
    // procesar() no lanza, así que lo que falló es la firma. Se registra sin la URL.
    almacenamiento.registrarErrorAlmacenamiento('firmar la descarga para el Procesador', error);
    respuesta = {
      error: { codigo: 'firma_fallida', mensaje: 'No se pudo preparar la descarga del archivo.', reintentable: true }
    };
  }

  const toma = { idExamen: examen.id_examen, intento: examen.intentos_procesamiento, gpu: false };
  const estado = await guardarResultado(toma, respuesta);
  registrarIntento(examen, respuesta, estado, Date.now() - inicio);
  return estado;
}

/*
Guarda la respuesta del Procesador como indica la nota del Paso 2 (sección 5): un resultado
cierra la toma con completar() y un error, con fallar(). Devuelve el estado en que quedó el
examen, o null si su toma ya no estaba vigente.

toma: { idExamen, intento, gpu }. El intento es el que devolvió la toma, y gpu dice de qué cola
viene: así un resultado atrasado no cierra una toma nueva, y una falla de la GPU no devuelve el
examen a la cola de la CPU.

Se exporta para los endpoints del worker de la GPU (routes/workerGpu.js), que responde con el
mismo contrato.
*/
async function guardarResultado(toma, respuesta) {
  try {
    if (respuesta.resultado) {
      return await examenes.completar({ ...toma, ...respuesta.resultado });
    }
    return await examenes.fallar({ ...toma, ...respuesta.error });
  } catch (error) {
    // La base no aceptó el resultado o no respondió. Se intenta dejar como fallo reintentable;
    // si tampoco se puede, la toma queda colgada y la libera la revisión periódica.
    console.error(
      `Lector: examen ${toma.idExamen}, no se pudo guardar el resultado:`,
      error?.code || '',
      error?.message || error
    );
    return examenes
      .fallar({
        ...toma,
        codigo: 'guardado_fallido',
        mensaje: toma.gpu
          ? 'No se pudo guardar el resultado del worker de la GPU.'
          : 'No se pudo guardar el resultado del Procesador.',
        reintentable: true
      })
      .catch(() => null);
  }
}

// Una línea por intento, sin la URL ni el Markdown.
function registrarIntento(examen, respuesta, estado, ms) {
  const { resultado, error } = respuesta;
  const que = resultado
    ? `Resultado ${resultado.resultado}${resultado.ruta ? ` por ${resultado.ruta}` : ''}.`
    : `Error ${error.codigo}, ${error.reintentable ? 'reintentable' : 'no reintentable'}: ${error.mensaje}`;
  const final = estado ? `Queda en ${estado}` : 'Su toma ya no era de este proceso';

  console.log(
    `Lector: examen ${examen.id_examen}, intento ${examen.intentos_procesamiento} de ${examenes.MAX_INTENTOS}. ` +
    `${que} ${final} (${ms} ms).`
  );
}

/*
Guarda lo que devuelve el worker del resumen y cierra su toma: con el texto, cerrarResumenListo();
con una falla, cerrarResumenConFalla(), que la vuelve a la cola si es reintentable y quedan
intentos. Devuelve el estado en que quedó el resumen, o null si su toma ya no estaba vigente.

toma: { idResumen, intento }. respuesta, ya validada en routes/workerGpu.js:
{ texto, modelo, versionPrompt } o { error: { codigo, mensaje, reintentable }, modelo, versionPrompt }.

Si la base rechaza el resumen, la toma se cierra como guardado_fallido, no reintentable: el worker
resume con temperatura 0 y semilla 42, así que repetirlo daría el mismo texto y el mismo rechazo.
Si tampoco se puede cerrar así, devuelve null y la toma queda en curso hasta que la libere el plazo.
*/
async function guardarResumen(toma, respuesta) {
  const { modelo = null, versionPrompt = null } = respuesta;

  try {
    if (respuesta.error) {
      return await examenes.cerrarResumenConFalla({
        ...toma,
        ...respuesta.error,
        modelo,
        versionPrompt,
        maxIntentos: MAX_INTENTOS_RESUMEN
      });
    }
    return await examenes.cerrarResumenListo({ ...toma, texto: respuesta.texto, modelo, versionPrompt });
  } catch (error) {
    console.error(
      `Resumen: resumen ${toma.idResumen}, no se pudo guardar la devolución:`,
      error?.code || '',
      error?.message || error
    );
    return examenes
      .cerrarResumenConFalla({
        ...toma,
        codigo: 'guardado_fallido',
        mensaje: 'No se pudo guardar el resumen del worker.',
        reintentable: false,
        modelo,
        versionPrompt,
        maxIntentos: MAX_INTENTOS_RESUMEN
      })
      .catch(() => null);
  }
}

/*
Revisión periódica: libera las tomas colgadas, las de la CPU y las del worker del PC (relecturas
con la GPU y resúmenes), cada una con su plazo, y despierta al despachador. Corre en todas las instancias, procesen o no la cola:
el cierre es atómico, así que si dos instancias liberan la misma toma, solo una la cierra. No se
superpone consigo misma, para que una base lenta no acumule consultas.
*/
async function revisar() {
  if (revisando) return;
  revisando = true;

  try {
    try {
      const liberadas = await examenes.liberarTomasColgadas({ plazoMinutos: PLAZO_TOMA_COLGADA_MIN });
      for (const { id_examen: idExamen, estado_ocr: estado } of liberadas) {
        console.warn(`Lector: examen ${idExamen}, toma colgada liberada. Queda en ${estado}.`);
      }
    } catch (error) {
      console.error('Lector: error al liberar las tomas colgadas:', error?.code || '', error?.message || error);
    }

    try {
      await liberarTomasColgadasGpu();
    } catch (error) {
      console.error('Lector: error al liberar las tomas colgadas de la GPU:', error?.code || '', error?.message || error);
    }

    try {
      await liberarTomasColgadasResumen();
    } catch (error) {
      console.error('Resumen: error al liberar las tomas colgadas:', error?.code || '', error?.message || error);
    }
  } finally {
    revisando = false;
  }

  despertar();
}

/*
Cierra cada toma de la GPU que pasó su plazo como un error reintentable: vuelve al estado de su
versión con la marca si le quedan intentos, o sin ella si se agotaron. Si el worker devuelve
después, la toma ya no está vigente y su resultado se rechaza.
*/
async function liberarTomasColgadasGpu() {
  const colgadas = await examenes.listarTomasColgadasGpu({ plazoMinutos: PLAZO_TOMA_COLGADA_GPU_MIN });

  for (const { id_examen: idExamen, intentos_procesamiento: intento } of colgadas) {
    const estado = await examenes.fallar({
      idExamen,
      intento,
      gpu: true,
      codigo: 'tiempo_agotado',
      mensaje: `El worker de la GPU no respondió en ${PLAZO_TOMA_COLGADA_GPU_MIN} min.`,
      reintentable: true
    });
    if (estado) {
      console.warn(`Lector GPU: examen ${idExamen}, intento ${intento}, toma colgada liberada. Queda en ${estado}.`);
    }
  }
}

/*
Cierra cada toma del resumen que pasó su plazo como un tiempo_agotado reintentable, en un solo
UPDATE: vuelve a la cola si le quedan intentos, o queda fallida si se agotaron. Si el worker
devuelve después, la toma ya no está vigente y su resumen se rechaza.
*/
async function liberarTomasColgadasResumen() {
  const liberadas = await examenes.liberarTomasColgadasResumen({
    plazoMinutos: PLAZO_TOMA_COLGADA_RESUMEN_MIN,
    maxIntentos: MAX_INTENTOS_RESUMEN,
    mensaje: `El worker no devolvió el resumen en ${PLAZO_TOMA_COLGADA_RESUMEN_MIN} min.`
  });

  for (const { id_resumen: idResumen, id_examen: idExamen, intentos, estado } of liberadas) {
    console.warn(
      `Resumen: examen ${idExamen}, resumen ${idResumen}, intento ${intentos} de ${MAX_INTENTOS_RESUMEN}, ` +
      `toma colgada liberada. Queda en ${estado}.`
    );
  }
}

// Se llama una vez, cuando la API empieza a escuchar.
function iniciar() {
  console.log(
    procesador.configurado
      ? 'Lector de exámenes activo: esta instancia procesa la cola.'
      : 'Lector de exámenes sin PROCESADOR_URL: esta instancia encola, pero no procesa la cola.'
  );
  // Los plazos van al log para verificar un despliegue sin tomar ningún examen.
  console.log(
    `Lector de exámenes: las tomas colgadas se liberan a los ${PLAZO_TOMA_COLGADA_MIN} min (CPU) ` +
    `y a los ${PLAZO_TOMA_COLGADA_GPU_MIN} min (GPU).`
  );
  console.log(
    `Resumen de exámenes: las tomas colgadas se liberan a los ${PLAZO_TOMA_COLGADA_RESUMEN_MIN} min, ` +
    `con hasta ${MAX_INTENTOS_RESUMEN} intentos.`
  );

  revisar();
  setInterval(revisar, INTERVALO_REVISION_MS);
}

module.exports = {
  iniciar,
  despertar,
  guardarResultado,
  PLAZO_TOMA_COLGADA_GPU_MIN,
  // Resumen
  guardarResumen,
  PLAZO_TOMA_COLGADA_RESUMEN_MIN,
  MAX_INTENTOS_RESUMEN
};
