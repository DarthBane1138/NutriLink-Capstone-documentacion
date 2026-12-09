const jwt = require('jsonwebtoken');
const { WORKER_GPU_TOKEN, JWT_SECRET } = require('../config.js');

/*
Prueba de punta a punta del resumen del paciente (pasos 2 y 6 de propuesta-resumen-paciente.md), sin
el proceso local ni el LLM: pide y consulta como la Web, y toma y devuelve como el proceso local.

Uso, desde la carpeta de la API (lee WORKER_GPU_TOKEN y JWT_SECRET del .env):
  node scripts/simular-resumen-paciente.js --paciente <id> --nutricionista <id>
  --api <url>   Otra API, por ejemplo https://nutrilinkapi-production.up.railway.app/api_nutrilink.
                Sin él, la local: http://localhost:3000/api_nutrilink.

Para llamar como la Web firma un JWT de 5 min del nutricionista con el JWT_SECRET del .env, como el
login: contra otra API solo sirve si el .env tiene su mismo JWT_SECRET.

Qué hace, y se detiene en el primer resultado que no sea el esperado:
  0. Revisa las colas de la GPU y del resumen de exámenes. Si hay algo, no pide: la toma no
     entregaría el pedido y quedaría abierto.
  1. Ronda con texto: pide, toma, devuelve un texto de 39 caracteres (espera 422), el texto (200,
     listo), el mismo otra vez (409) y consulta.
  2. Ronda con falla: pide, toma, devuelve modelo_no_disponible (200, fallido) y consulta: el texto
     de la ronda 1 tiene que seguir visible.
  Cada consulta exige además fecha_hora_cita_texto (Paso 6): null o YYYY-MM-DDTHH:MI, sin Z.

Se corre con el proceso local detenido, que podría tomar el pedido antes que el script, y sin citas
en la ventana (SELECT * FROM fn_citas_ventana_resumen(); en pgAdmin). Desde el Paso 6, cada toma
encola también los pedidos de esas citas: la ronda 2 tomaría uno de ellos, más antiguo que el suyo,
y lo dejaría en curso.

Deja dos pedidos cerrados del paciente, listo y fallido, con el modelo simulador-paso2. No se borran
solos, y la Web muestra ese texto hasta el primer resumen real. Nunca muestra los tokens ni el
contenido de la ficha.
*/

const API_LOCAL = 'http://localhost:3000/api_nutrilink';
const TIEMPO_MAXIMO_MS = 30_000;
const DURACION_JWT = '5m';
const MODELO = 'simulador-paso2';
const VERSION_PROMPT = 'simulado';
const LARGO_MINIMO_RESUMEN = 40; // el mínimo de la API

const formatoNumero = (n) => Number(n).toLocaleString('es-CL');
const largo = (texto) => [...texto].length;

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

function leerArgumentos(argv) {
  const opciones = {};
  for (let i = 0; i < argv.length; i += 2) {
    const nombre = argv[i];
    const valor = argv[i + 1];
    if (!['--api', '--paciente', '--nutricionista'].includes(nombre) || valor === undefined) {
      salir(`Argumento no reconocido: ${nombre}. Ver el uso al comienzo de scripts/simular-resumen-paciente.js.`);
    }
    opciones[nombre.slice(2)] = valor;
  }
  return opciones;
}

// Llama a la API con el token que corresponda. No sigue redirecciones: una redirección reenviaría el token.
async function llamarApi(base, ruta, { metodo = 'GET', token, cuerpo } = {}) {
  let respuesta;
  try {
    respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${token}`,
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

// Si el código HTTP no es el esperado, se detiene con el mensaje de la API.
function esperar(que, r, codigo) {
  if (r.status !== codigo) {
    salir(`${que}: se esperaba HTTP ${codigo} y llegó ${r.status}. ${r.datos?.mensaje || 'Sin mensaje de la API.'}`);
  }
}

function comprobar(condicion, mensaje) {
  if (!condicion) salir(`Resultado inesperado: ${mensaje}`);
}

async function revisarTurnos(base) {
  const gpu = await llamarApi(base, '/worker_gpu/cola', { token: WORKER_GPU_TOKEN });
  esperar('Cola de la GPU', gpu, 200);
  const examenes = await llamarApi(base, '/worker_gpu/resumen/cola', { token: WORKER_GPU_TOKEN });
  esperar('Cola del resumen de exámenes', examenes, 200);

  const { en_espera: gpuEspera, procesando } = gpu.datos.cola;
  const { en_espera: resumenEspera, en_curso } = examenes.datos.cola;
  console.log(
    `Turnos: GPU con ${gpuEspera} en espera y ${procesando} en proceso; ` +
    `resúmenes de exámenes con ${resumenEspera} en espera y ${en_curso} en curso.`
  );
  if (gpuEspera + procesando + resumenEspera + en_curso > 0) {
    salir('Hay exámenes pendientes y la toma no entregaría el pedido. No se pidió nada: vuelva a correr el script con las colas vacías.');
  }
}

// Pide como la Web y toma como el proceso local. Devuelve el id del pedido.
async function pedirYTomar(base, jwtNutricionista, idPaciente) {
  const p = await llamarApi(base, `/resumen_paciente/${idPaciente}`, { metodo: 'POST', token: jwtNutricionista });
  if (p.status === 403 && p.datos?.mensaje === 'Token inválido o expirado.') {
    salir('Pedir: HTTP 403 por el JWT. El JWT_SECRET del .env no es el de esa API.');
  }
  esperar('Pedir', p, 202);
  const pedido = p.datos.resumen;
  const id = pedido.id_paciente_resumen;
  console.log(`Pedir: HTTP 202. ${p.datos.mensaje} Pedido ${id}, en ${pedido.estado}.`);
  if (pedido.estado !== 'en_cola') {
    salir(`El pedido ${id} ya estaba en curso, de una corrida anterior. La base lo cierra como tiempo_agotado si se vuelve a pedir 5 min después de que se tomó.`);
  }

  const t = await llamarApi(base, '/worker_gpu/resumen_paciente/tomar', { metodo: 'POST', token: WORKER_GPU_TOKEN });
  esperar('Tomar', t, 200);
  const trabajo = t.datos.trabajo;
  if (!trabajo) {
    salir(`Tomar: HTTP 200 sin trabajo. ${t.datos.mensaje} El pedido ${id} queda en cola: la próxima corrida lo retoma.`);
  }
  if (trabajo.id_paciente_resumen !== id) {
    salir(`Tomar: se tomó el pedido ${trabajo.id_paciente_resumen} y no el ${id}. Queda en curso, sin devolver.`);
  }
  const claves = Object.keys(trabajo.ficha ?? {});
  console.log(
    `Tomar: HTTP 200. Pedido ${id}, ficha de ${formatoNumero(largo(JSON.stringify(trabajo.ficha)))} caracteres, ` +
    `con las claves ${claves.join(', ')}.`
  );
  return id;
}

function devolver(base, id, cuerpo) {
  return llamarApi(base, `/worker_gpu/resumen_paciente/devolver/${id}`, { metodo: 'POST', token: WORKER_GPU_TOKEN, cuerpo });
}

async function consultar(base, jwtNutricionista, idPaciente) {
  const c = await llamarApi(base, `/resumen_paciente/${idPaciente}`, { token: jwtNutricionista });
  esperar('Consultar', c, 200);
  const resumen = c.datos.resumen;
  comprobar(resumen, 'la consulta no trae ningún pedido.');
  comprobar(/Z$/.test(resumen.fecha_pedido), `fecha_pedido no viene en UTC con Z (${resumen.fecha_pedido}).`);
  // La cita del texto es hora civil de Chile, sin Z. Sin la clave, a la API le falta el Paso 6 o a la
  // base, la migración 09.
  const cita = resumen.fecha_hora_cita_texto;
  comprobar(
    cita === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(cita),
    `fecha_hora_cita_texto no es null ni YYYY-MM-DDTHH:MI (${cita}).`
  );
  return resumen;
}

async function rondaConTexto(base, jwtNutricionista, idPaciente) {
  console.log('\nRonda 1, con texto');
  const id = await pedirYTomar(base, jwtNutricionista, idPaciente);
  const etiquetas = { modelo: MODELO, version_prompt: VERSION_PROMPT };

  const corto = await devolver(base, id, { texto: 'Texto simulado y corto.'.padEnd(LARGO_MINIMO_RESUMEN - 1, '.'), ...etiquetas });
  esperar(`Devolver un texto de ${LARGO_MINIMO_RESUMEN - 1} caracteres`, corto, 422);
  console.log(`Devolver un texto de ${LARGO_MINIMO_RESUMEN - 1} caracteres: HTTP 422, como se esperaba. ${corto.datos.mensaje}`);

  const texto =
    `Resumen simulado (Paso 2 · API): texto de prueba del script, no viene de un LLM. ` +
    `Pedido ${id}, ${new Date().toISOString()}.`;
  const d = await devolver(base, id, { texto, ...etiquetas });
  esperar('Devolver el texto', d, 200);
  comprobar(d.datos.resumen.estado === 'listo', `el pedido quedó en ${d.datos.resumen.estado}, no en listo.`);
  console.log(`Devolver el texto: HTTP 200. ${d.datos.mensaje} Queda en listo.`);

  const otra = await devolver(base, id, { texto, ...etiquetas });
  esperar('Devolver otra vez', otra, 409);
  console.log(`Devolver otra vez: HTTP 409, como se esperaba. ${otra.datos.mensaje}`);

  const r = await consultar(base, jwtNutricionista, idPaciente);
  comprobar(r.id_paciente_resumen === id && r.estado === 'listo', `el último pedido es el ${r.id_paciente_resumen}, en ${r.estado}.`);
  comprobar(r.texto === texto, 'el texto de la consulta no es el que se devolvió.');
  console.log(
    `Consultar: HTTP 200. Pedido ${id} en listo, pedido el ${r.fecha_pedido}; texto de ${largo(r.texto)} ` +
    `caracteres (${r.modelo}, prompt ${r.version_prompt}), del ${r.fecha_texto}, ` +
    (r.fecha_hora_cita_texto ? `para la cita del ${r.fecha_hora_cita_texto}.` : 'sin cita.')
  );
  return { id, texto };
}

async function rondaConFalla(base, jwtNutricionista, idPaciente, anterior) {
  console.log('\nRonda 2, con falla');
  const id = await pedirYTomar(base, jwtNutricionista, idPaciente);

  const d = await devolver(base, id, {
    error: { codigo: 'modelo_no_disponible', mensaje: 'Falla simulada (Paso 2 · API): Ollama no responde.' },
    modelo: MODELO,
    version_prompt: VERSION_PROMPT
  });
  esperar('Devolver la falla', d, 200);
  comprobar(d.datos.resumen.estado === 'fallido', `el pedido quedó en ${d.datos.resumen.estado}, no en fallido.`);
  console.log(`Devolver la falla: HTTP 200. ${d.datos.mensaje} Queda en fallido.`);

  const r = await consultar(base, jwtNutricionista, idPaciente);
  comprobar(r.id_paciente_resumen === id && r.estado === 'fallido', `el último pedido es el ${r.id_paciente_resumen}, en ${r.estado}.`);
  comprobar(r.falla?.codigo === 'modelo_no_disponible', 'la consulta no trae la falla modelo_no_disponible.');
  comprobar(r.texto === anterior.texto, `la consulta no trae el texto del pedido ${anterior.id}.`);
  console.log(
    `Consultar: HTTP 200. Pedido ${id} en fallido (${r.falla.codigo}); el texto sigue siendo el del ` +
    `pedido ${anterior.id}, del ${r.fecha_texto}.`
  );
  return id;
}

async function principal() {
  const { api, paciente, nutricionista } = leerArgumentos(process.argv.slice(2));
  const base = (api || API_LOCAL).replace(/\/+$/, '');

  if (!/^https?:\/\//.test(base)) salir('--api debe empezar con http:// o https://.');
  if (!/^[1-9][0-9]*$/.test(paciente ?? '') || !/^[1-9][0-9]*$/.test(nutricionista ?? '')) {
    salir('--paciente y --nutricionista son obligatorios y deben ser enteros positivos.');
  }
  console.log(`API: ${base}. Paciente ${paciente}, nutricionista ${nutricionista}.`);

  const jwtNutricionista = jwt.sign(
    { id_nutricionista: Number(nutricionista), rol: 'nutricionista' },
    JWT_SECRET,
    { expiresIn: DURACION_JWT }
  );

  await revisarTurnos(base);
  const anterior = await rondaConTexto(base, jwtNutricionista, paciente);
  const idFalla = await rondaConFalla(base, jwtNutricionista, paciente, anterior);

  console.log(`\nTodo como se esperaba. Quedan dos pedidos cerrados del paciente ${paciente}: ${anterior.id} (listo) y ${idFalla} (fallido).`);
}

principal();
