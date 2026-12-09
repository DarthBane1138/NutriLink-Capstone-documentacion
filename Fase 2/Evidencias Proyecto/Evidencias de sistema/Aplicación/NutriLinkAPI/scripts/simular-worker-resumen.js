const { WORKER_GPU_TOKEN } = require('../config.js');

/*
Simula al worker del resumen (Paso 12) para probar los endpoints de /api_nutrilink/worker_gpu/resumen
sin Ollama ni el LLM: toma un resumen de la cola y devuelve un texto de prueba, o la falla que se le
pida.

Uso, desde la carpeta de la API (lee WORKER_GPU_TOKEN del .env):
  node scripts/simular-worker-resumen.js cola
  node scripts/simular-worker-resumen.js tomar --resultado <resultado>
  --api <url>   Otra API, por ejemplo https://nutrilinkapi-production.up.railway.app/api_nutrilink.
                Sin él, la local: http://localhost:3000/api_nutrilink.

  <resultado>   listo             Un texto simulado, con el modelo simulador-paso12_3 y el prompt simulado
                error             modelo_no_disponible, reintentable: como si Ollama no respondiera
                error_definitivo  validacion, no reintentable

cola no cambia nada. tomar sí: un listo deja un resumen guardado en la versión vigente del examen, que
no se borra solo; se reconoce por su modelo, simulador-paso12_3. Nunca se muestran el token ni el
Markdown del examen.
*/

const API_LOCAL = 'http://localhost:3000/api_nutrilink';
const TIEMPO_MAXIMO_MS = 30_000;
const MODELO = 'simulador-paso12_3';
const VERSION_PROMPT = 'simulado';
const RESULTADOS = ['listo', 'error', 'error_definitivo'];

const formatoNumero = (n) => Number(n).toLocaleString('es-CL');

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
    if (!['--api', '--resultado'].includes(nombre) || valor === undefined) {
      salir(`Argumento no reconocido: ${nombre}. Ver el uso al comienzo de scripts/simular-worker-resumen.js.`);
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

// El cuerpo de la devolución según el resultado pedido: lo mismo que devolvería el worker real.
function armarDevolucion(trabajo, resultado) {
  const base = { intento: trabajo.intento, modelo: MODELO, version_prompt: VERSION_PROMPT };

  if (resultado === 'error') {
    return {
      ...base,
      error: { codigo: 'modelo_no_disponible', mensaje: 'Error simulado: Ollama no responde (Paso 12.3).', reintentable: true }
    };
  }
  if (resultado === 'error_definitivo') {
    return {
      ...base,
      error: { codigo: 'validacion', mensaje: 'Error simulado: el resumen no pasó la validación (Paso 12.3).', reintentable: false }
    };
  }

  return {
    ...base,
    texto:
      `Resumen simulado (Paso 12.3): texto de prueba del cliente del worker del resumen, no viene de un LLM. ` +
      `Versión ${trabajo.numero_version} del Markdown, intento ${trabajo.intento} de ${trabajo.max_intentos}, ` +
      `${new Date().toISOString()}.`
  };
}

async function cola(base) {
  const r = await llamarApi(base, '/worker_gpu/resumen/cola');
  if (r.status !== 200) informarError('Cola del resumen', r);
  console.log(`Cola del resumen: ${r.datos.cola.en_espera} en espera, ${r.datos.cola.en_curso} en curso.`);
}

async function tomar(base, resultado) {
  const r = await llamarApi(base, '/worker_gpu/resumen/tomar', { metodo: 'POST' });
  if (r.status !== 200) informarError('Tomar', r);

  const trabajo = r.datos.trabajo;
  if (!trabajo) {
    console.log('La cola del resumen está vacía: no se tomó nada.');
    return;
  }
  console.log(
    `Tomado: «${trabajo.nombre_examen}», versión ${trabajo.numero_version} (aviso ${trabajo.aviso_calidad}), ` +
    `intento ${trabajo.intento} de ${trabajo.max_intentos}, plazo ${trabajo.plazo_minutos} min, ` +
    `Markdown de ${formatoNumero([...trabajo.markdown].length)} caracteres.`
  );

  const devolucion = armarDevolucion(trabajo, resultado);
  const d = await llamarApi(base, `/worker_gpu/resumen/devolver/${trabajo.id_resumen}`, { metodo: 'POST', cuerpo: devolucion });
  const que = devolucion.error ? `error ${devolucion.error.codigo}` : 'listo';
  if (d.status !== 200) informarError(`Devolución (${que})`, d);
  console.log(`Devolución (${que}): HTTP 200. ${d.datos.mensaje} Queda en ${d.datos.resumen.estado}.`);
}

async function principal() {
  const { comando, api, resultado } = leerArgumentos(process.argv.slice(2));
  const base = (api || API_LOCAL).replace(/\/+$/, '');

  if (!/^https?:\/\//.test(base)) salir('--api debe empezar con http:// o https://.');
  console.log(`API: ${base}`);

  if (comando === 'cola') return cola(base);

  if (comando === 'tomar') {
    if (!RESULTADOS.includes(resultado)) salir(`--resultado debe ser ${RESULTADOS.join(', ')}. No se tomó nada.`);
    return tomar(base, resultado);
  }

  salir('Comando no reconocido: use cola o tomar. Ver el uso al comienzo de scripts/simular-worker-resumen.js.');
}

principal();
