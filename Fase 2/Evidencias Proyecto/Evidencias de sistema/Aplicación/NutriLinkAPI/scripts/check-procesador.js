const { PROCESADOR_URL, PROCESADOR_API_KEY } = require('../config.js');

/*
Revisa que esta instancia de la API llegue al Procesador y que la clave sea la correcta, sin
procesar ningún examen. Llama a /salud y después a /procesar con un cuerpo vacío: con la
clave correcta el Procesador rechaza el cuerpo (422); con una equivocada responde 401 antes
de mirarlo.
*/

const TIEMPO_MAXIMO_MS = 10_000;

async function checkProcesador() {
    if (!PROCESADOR_URL) {
        console.error('Falta PROCESADOR_URL: sin ella, esta instancia de la API no procesa la cola.');
        process.exit(1);
    }

    const base = PROCESADOR_URL.replace(/\/+$/, '');

    try {
        const salud = await fetch(`${base}/salud`, { signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS) });
        if (!salud.ok) {
            throw new Error(`/salud respondió HTTP ${salud.status}.`);
        }

        const prueba = await fetch(`${base}/procesar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-API-Key': PROCESADOR_API_KEY },
            body: '{}',
            redirect: 'error',
            signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS)
        });

        if (prueba.status === 401) {
            throw new Error('el Procesador rechazó la clave (401). Revise que PROCESADOR_API_KEY sea la misma en los dos .env.');
        }
        if (prueba.status !== 422) {
            throw new Error(`/procesar respondió HTTP ${prueba.status}; se esperaba 422.`);
        }

        console.log(`Conexión con el Procesador OK en ${base}. La clave es correcta.`);
    } catch (error) {
        console.error(`Error al conectar con el Procesador (${base}):`, error.cause?.code || error.message);
        process.exit(1);
    }
}

checkProcesador();
