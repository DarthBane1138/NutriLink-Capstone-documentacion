const { PROCESADOR_URL, PROCESADOR_API_KEY } = require('../config.js');

/*
Cliente del Procesador, el servicio en Python que convierte cada examen a Markdown.

Es el único archivo que sabe cómo se le habla: su URL, su clave y el contrato de su
respuesta (nota de traspaso del Paso 2). procesar() nunca lanza; devuelve { resultado } o
{ error }:

  { resultado: { resultado, tipoDocumento, ruta, calidad, avisoCalidad, motor, markdown } }
  { resultado: { resultado: 'no_procesable', motivo: { codigo, mensaje } } }
  { error: { codigo, mensaje, reintentable } }

La URL prefirmada viaja en el cuerpo de la petición y el Markdown en la respuesta. Las dos
son datos de salud, así que este archivo no registra nada y ningún mensaje de error las
incluye.

El worker de la GPU corre el mismo código del Procesador en el PC y devuelve el mismo contrato,
pero por los endpoints de routes/workerGpu.js. validarResultadoGpu() revisa esa respuesta.
*/

/*
El Procesador responde cuando termina. El peor caso medido en Railway (nota del Paso 6) es de
unos 95 s: despertar el servicio (~2 s), la descarga, la carga de Docling (~10 s), su tope de
75 s y la última página. Ese tope se fijó para caber aquí. No conviene bajarlo: el Procesador
convierte de a un examen, así que un reintento esperaría a que termine la conversión cortada.
*/
const TIEMPO_MAXIMO_MS = 120_000;

/*
Combinaciones válidas de ruta, resultado y aviso (nota del Paso 2). Por esta vía solo llegan
las rutas de CPU: los resultados de la GPU vuelven por los endpoints del worker.

docling_cpu + listo admite texto_pdf para cuando Docling usó solo la capa de texto del PDF,
sin OCR, como un tipo A que no pasó la validación por su estructura: ahí 'ocr' sería inexacto.
*/
const AVISOS_POR_RUTA_Y_RESULTADO = {
  'algoritmo_a:listo': ['texto_pdf'],
  'docling_cpu:listo': ['ocr', 'texto_pdf'],
  'docling_cpu:provisorio': ['calidad_baja_pendiente']
};

// Las del worker de la GPU (nota del Paso 2): releído con buen resultado, o sigue bajo.
const AVISOS_GPU_POR_RUTA_Y_RESULTADO = {
  'vlm_gpu:listo': ['gpu'],
  'vlm_gpu:calidad_baja': ['gpu_calidad_baja']
};

/*
Códigos con que un proxy avisa que el servicio de atrás no respondió. En Railway llegan con el
JSON del proxy ({ status, code, message }), no con el del Procesador: cuando el proceso se cae
o se reinicia, o en el primer pedido a un servicio dormido. Son pasajeros, así que se reintentan.
*/
const HTTP_NO_DISPONIBLE = [502, 503, 504];

const TIPOS_DOCUMENTO = ['A', 'B', 'C', 'D1', 'D2'];

// Largo de examen_version_markdown.motor.
const LARGO_MAXIMO_MOTOR = 50;

// Sin URL, esta instancia no procesa la cola (ver config.js).
const configurado = Boolean(PROCESADOR_URL);

const errorDe = (codigo, mensaje, reintentable) => ({ error: { codigo, mensaje, reintentable } });

// Un cuerpo que no es JSON, como la página de error de un proxy, queda en null.
function leerJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

/*
Revisa que una respuesta 200 cumpla el contrato antes de guardarla. La base también la
rechazaría, pero a mitad de la transacción y con un error poco claro; acá se rechaza entera.
Devuelve el resultado con los nombres que usa la cola, o null si no cumple.

avisosPorRutaYResultado dice qué rutas acepta: las de la CPU para el Procesador y las de la GPU
para el worker, así ninguno puede devolver un resultado de la otra cola.
*/
function validarResultado(cuerpo, avisosPorRutaYResultado) {
  if (!cuerpo || typeof cuerpo !== 'object') return null;

  if (cuerpo.resultado === 'no_procesable') {
    const motivo = cuerpo.motivo;
    if (!motivo || typeof motivo.codigo !== 'string' || typeof motivo.mensaje !== 'string') {
      return null;
    }
    return { resultado: 'no_procesable', motivo: { codigo: motivo.codigo, mensaje: motivo.mensaje } };
  }

  const avisosValidos = avisosPorRutaYResultado[`${cuerpo.ruta}:${cuerpo.resultado}`];
  if (!avisosValidos || !avisosValidos.includes(cuerpo.aviso_calidad)) return null;
  if (!TIPOS_DOCUMENTO.includes(cuerpo.tipo_documento)) return null;
  if (typeof cuerpo.markdown !== 'string' || cuerpo.markdown.trim() === '') return null;

  const calidad = cuerpo.calidad ?? null;
  if (calidad !== null && !(typeof calidad === 'number' && calidad >= 0 && calidad <= 1)) return null;

  const motor = cuerpo.motor ?? null;
  if (motor !== null && !(typeof motor === 'string' && motor.length <= LARGO_MAXIMO_MOTOR)) return null;

  return {
    resultado: cuerpo.resultado,
    tipoDocumento: cuerpo.tipo_documento,
    ruta: cuerpo.ruta,
    calidad,
    avisoCalidad: cuerpo.aviso_calidad,
    motor,
    markdown: cuerpo.markdown
  };
}

/*
Pide al Procesador que convierta un examen. url es la URL prefirmada de descarga del archivo;
idExamen y mime solo le sirven para sus registros y para compararlos con la firma de bytes.

No sigue redirecciones: una redirección reenviaría la clave y la URL firmada a otro servidor.
*/
async function procesar({ url, idExamen, mime }) {
  if (!configurado) {
    return errorDe('sin_configurar', 'Esta instancia de la API no tiene PROCESADOR_URL.', false);
  }

  let respuesta;
  let texto;

  try {
    respuesta = await fetch(`${PROCESADOR_URL.replace(/\/+$/, '')}/procesar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': PROCESADOR_API_KEY },
      body: JSON.stringify({ url, id_examen: idExamen, mime }),
      redirect: 'error',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS)
    });
    texto = await respuesta.text();
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      return errorDe('tiempo_agotado', `El Procesador no respondió en ${TIEMPO_MAXIMO_MS / 1000} s.`, true);
    }

    // Del error de red se usa solo la causa (ECONNREFUSED, ENOTFOUND...), nunca el error completo.
    const causa = error?.cause?.code || error?.cause?.message || error?.name || 'desconocida';
    const mensaje = respuesta
      ? `Se cortó la conexión con el Procesador (${causa}).`
      : `No se pudo conectar con el Procesador (${causa}).`;
    return errorDe('sin_conexion', mensaje, true);
  }

  // Lo que se decide a partir de acá depende del código HTTP; que el cuerpo sea JSON o no, no
  // basta para saber si conviene reintentar.
  const cuerpo = leerJson(texto);

  if (respuesta.status === 200) {
    const resultado = validarResultado(cuerpo, AVISOS_POR_RUTA_Y_RESULTADO);
    if (!resultado) {
      return errorDe('respuesta_invalida', 'La respuesta del Procesador no cumple el contrato.', false);
    }
    return { resultado };
  }

  // Error con el formato del Procesador: manda su campo reintentable. Incluye su propio 502,
  // descarga_fallida, que sí trae este formato.
  const error = cuerpo?.error;
  if (error && typeof error.codigo === 'string' && typeof error.mensaje === 'string') {
    return errorDe(error.codigo, error.mensaje, error.reintentable === true);
  }

  // Respondió el proxy en su nombre: el Procesador no está disponible por ahora.
  if (HTTP_NO_DISPONIBLE.includes(respuesta.status)) {
    return errorDe('no_disponible', `El Procesador no está disponible (HTTP ${respuesta.status}).`, true);
  }

  // Otra respuesta, como el 404 de una URL mal configurada: se reintenta solo si el problema
  // parece pasajero.
  const pasajero = respuesta.status >= 500 || respuesta.status === 408 || respuesta.status === 429;
  return errorDe(
    'respuesta_invalida',
    `El Procesador respondió HTTP ${respuesta.status} sin el formato esperado.`,
    pasajero
  );
}

// La respuesta del worker de la GPU, con el mismo contrato y solo las rutas de la GPU.
const validarResultadoGpu = (cuerpo) => validarResultado(cuerpo, AVISOS_GPU_POR_RUTA_Y_RESULTADO);

module.exports = { configurado, procesar, validarResultadoGpu };
