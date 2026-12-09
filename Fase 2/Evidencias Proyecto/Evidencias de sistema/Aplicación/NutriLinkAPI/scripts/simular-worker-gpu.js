const { WORKER_GPU_TOKEN } = require('../config.js');

/*
Simula al worker de la GPU para probar los endpoints de /api_nutrilink/worker_gpu sin Docling ni
GPU: toma un examen de la cola de la GPU, lo descarga con la URL prefirmada que entrega la API y
devuelve un Markdown de prueba, o el resultado o error que se le pida.

Uso, desde la carpeta de la API (lee WORKER_GPU_TOKEN del .env):
  node scripts/simular-worker-gpu.js cola
  node scripts/simular-worker-gpu.js tomar --resultado <resultado> [--tipo <tipo>]
  --api <url>   Otra API, por ejemplo https://nutrilinkapi-production.up.railway.app/api_nutrilink.
                Sin él, la local: http://localhost:3000/api_nutrilink.

  <resultado>   listo | calidad_baja | no_procesable | error | error_definitivo
  <tipo>        A | B | C | D1 | D2. Obligatorio con listo y calidad_baja: el simulador no clasifica.

cola no cambia nada. tomar sí: un listo o un calidad_baja deja una versión nueva del Markdown, que
no se borra. El archivo se descarga solo en memoria. Nunca se muestran la URL firmada, el token ni
el contenido del examen.
*/

const API_LOCAL = 'http://localhost:3000/api_nutrilink';
const TIEMPO_MAXIMO_MS = 30_000;
const MOTOR = 'simulador-paso9';
const RESULTADOS = ['listo', 'calidad_baja', 'no_procesable', 'error', 'error_definitivo'];
const TIPOS = ['A', 'B', 'C', 'D1', 'D2'];

// Firmas de los primeros bytes, para mostrar qué se descargó sin mostrar el contenido.
const FIRMAS = [
  ['PDF', (b) => b.subarray(0, 5).toString('latin1') === '%PDF-'],
  ['PNG', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['JPEG', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['WEBP', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP']
];

const formatoBytes = (n) => `${Number(n).toLocaleString('es-CL')} bytes`;

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

function leerArgumentos(argv) {
  const [comando, ...resto] = argv;
  const opciones = {};
  for (let i = 0; i < resto.length; i += 2) {
    const nombre = resto[i];
    const valor = resto[i + 1];
    if (!['--api', '--resultado', '--tipo'].includes(nombre) || valor === undefined) {
      salir(`Argumento no reconocido: ${nombre}. Ver el uso al comienzo de scripts/simular-worker-gpu.js.`);
    }
    opciones[nombre.slice(2)] = valor;
  }
  return { comando, ...opciones };
}

// Llama a la API con el token. No sigue redirecciones: una redirección reenviaría el token.
async function llamarApi(base, ruta, { metodo = 'GET', cuerpo } = {}) {
  let respuesta;
  try {
    respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${WORKER_GPU_TOKEN}`,
        ...(cuerpo ? { 'Content-Type': 'application/json' } : {})
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS)
    });
  } catch (error) {
    salir(`No se pudo conectar con la API (${base}): ${error?.cause?.code || error?.name || 'error desconocido'}.`);
  }

  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    // Sin JSON: se informa solo el código HTTP.
  }
  return { status: respuesta.status, datos };
}

function informarError(que, { status, datos }) {
  salir(`${que}: HTTP ${status}. ${datos?.mensaje || 'Sin mensaje de la API.'}`);
}

/*
Descarga el archivo en memoria. Devuelve { bytes, firma } o { error } con el mismo contrato que
usaría el worker real: un almacenamiento que no responde es una descarga_fallida reintentable.
*/
async function descargar(url) {
  let respuesta;
  try {
    respuesta = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS) });
  } catch (error) {
    return { error: `No se pudo descargar el examen (${error?.cause?.code || error?.name || 'error desconocido'}).` };
  }
  if (respuesta.status !== 200) {
    return { error: `El almacenamiento respondió HTTP ${respuesta.status} al descargar el examen.` };
  }
  const bytes = Buffer.from(await respuesta.arrayBuffer());
  const firma = FIRMAS.find(([, coincide]) => coincide(bytes))?.[0] || 'desconocida';
  return { bytes, firma };
}

function markdownDePrueba(trabajo, bytes) {
  return [
    '## Relectura simulada (Paso 9)',
    '',
    'Markdown de prueba del simulador del worker de la GPU: no viene de Docling ni de un VLM.',
    '',
    '| Dato | Valor |',
    '| --- | --- |',
    `| Intento | ${trabajo.intento} de ${trabajo.max_intentos} |`,
    `| Bytes descargados | ${bytes} |`,
    `| Fecha | ${new Date().toISOString()} |`,
    ''
  ].join('\n');
}

// El cuerpo de la devolución según el resultado pedido: lo mismo que respondería el Procesador.
function armarDevolucion(trabajo, resultado, tipo, bytes) {
  const base = { intento: trabajo.intento };

  if (resultado === 'error' || resultado === 'error_definitivo') {
    const reintentable = resultado === 'error';
    return {
      ...base,
      error: {
        codigo: 'error_interno',
        mensaje: reintentable ? 'Error simulado del worker (Paso 9).' : 'Error simulado del worker, no reintentable (Paso 9).',
        reintentable
      }
    };
  }

  if (resultado === 'no_procesable') {
    return {
      ...base,
      resultado: 'no_procesable',
      tipo_documento: null,
      ruta: null,
      calidad: null,
      aviso_calidad: null,
      motor: null,
      markdown: null,
      motivo: { codigo: 'no_parece_examen', mensaje: 'El documento no parece un examen de laboratorio.' }
    };
  }

  const listo = resultado === 'listo';
  return {
    ...base,
    resultado,
    tipo_documento: tipo,
    ruta: 'vlm_gpu',
    calidad: listo ? 1 : 0.5,
    aviso_calidad: listo ? 'gpu' : 'gpu_calidad_baja',
    motor: MOTOR,
    markdown: markdownDePrueba(trabajo, bytes),
    motivo: null
  };
}

async function cola(base) {
  const r = await llamarApi(base, '/worker_gpu/cola');
  if (r.status !== 200) informarError('Cola de la GPU', r);
  console.log(`Cola de la GPU: ${r.datos.cola.en_espera} en espera, ${r.datos.cola.procesando} procesando.`);
}

async function tomar(base, resultado, tipo) {
  const r = await llamarApi(base, '/worker_gpu/tomar', { metodo: 'POST' });
  if (r.status !== 200) informarError('Tomar', r);

  const trabajo = r.datos.trabajo;
  if (!trabajo) {
    console.log('La cola de la GPU está vacía: no se tomó nada.');
    return;
  }
  console.log(
    `Tomado: «${trabajo.nombre_examen}» (${trabajo.tipo_mime}, ${formatoBytes(trabajo.tamano_bytes)}), ` +
    `intento ${trabajo.intento} de ${trabajo.max_intentos}, plazo ${trabajo.plazo_minutos} min.`
  );

  // Como el worker real: si la descarga falla o no calza, se devuelve una descarga_fallida.
  const descarga = await descargar(trabajo.descarga.url);
  let devolucion;
  if (descarga.error) {
    console.log(`Descarga fallida: ${descarga.error}`);
    devolucion = { intento: trabajo.intento, error: { codigo: 'descarga_fallida', mensaje: descarga.error, reintentable: true } };
  } else if (descarga.bytes.length !== trabajo.tamano_bytes) {
    const mensaje = `El archivo descargado tiene ${descarga.bytes.length} bytes; se esperaban ${trabajo.tamano_bytes}.`;
    console.log(`Descarga incompleta: ${mensaje}`);
    devolucion = { intento: trabajo.intento, error: { codigo: 'descarga_fallida', mensaje, reintentable: true } };
  } else {
    console.log(`Descarga: ${formatoBytes(descarga.bytes.length)}, firma ${descarga.firma}, igual a tamano_bytes.`);
    devolucion = armarDevolucion(trabajo, resultado, tipo, descarga.bytes.length);
  }

  const d = await llamarApi(base, `/worker_gpu/devolver/${trabajo.uuid_examen}`, { metodo: 'POST', cuerpo: devolucion });
  const que = devolucion.error ? `error ${devolucion.error.codigo}` : `${devolucion.resultado}${devolucion.tipo_documento ? `, tipo ${devolucion.tipo_documento}` : ''}`;
  if (d.status !== 200) informarError(`Devolución (${que})`, d);
  console.log(
    `Devolución (${que}): HTTP 200. ${d.datos.mensaje} ` +
    `Queda en ${d.datos.examen.estado_ocr}, requiere_gpu ${d.datos.examen.requiere_gpu}.`
  );
}

async function principal() {
  const { comando, api, resultado, tipo } = leerArgumentos(process.argv.slice(2));
  const base = (api || API_LOCAL).replace(/\/+$/, '');

  if (!/^https?:\/\//.test(base)) salir('--api debe empezar con http:// o https://.');
  console.log(`API: ${base}`);

  if (comando === 'cola') return cola(base);

  if (comando === 'tomar') {
    if (!RESULTADOS.includes(resultado)) salir(`--resultado debe ser ${RESULTADOS.join(', ')}.`);
    if (['listo', 'calidad_baja'].includes(resultado) && !TIPOS.includes(tipo)) {
      salir(`Con ${resultado}, --tipo es obligatorio: ${TIPOS.join(', ')}. No se tomó nada.`);
    }
    return tomar(base, resultado, tipo);
  }

  salir('Comando no reconocido: use cola o tomar. Ver el uso al comienzo de scripts/simular-worker-gpu.js.');
}

principal();
