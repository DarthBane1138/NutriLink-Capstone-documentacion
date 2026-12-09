process.env.TZ = 'UTC';

/*
La línea de arriba fija la zona del proceso en UTC, la misma de Railway y de la base, y va antes que
todo. pg convierte los timestamp y date sin zona a Date con la zona de Node: sin ella, en un PC con
hora de Chile las fechas salen corridas 3 horas (4 en invierno) respecto de Railway. No es una
variable de entorno: es un valor fijo, y pisa cualquier TZ que traiga el sistema o el .env.
*/
require('dotenv').config({ quiet: true });

const REQUIRED_R2_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ENDPOINT',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET'
];

const missingR2Vars = REQUIRED_R2_VARS.filter((key) => !process.env[key]);

if (missingR2Vars.length > 0) {
  console.error(
    `Faltan variables de entorno de Cloudflare R2: ${missingR2Vars.join(', ')}. ` +
    'Definelas en el .env local o en el panel "Variables" de Railway antes de arrancar la API.'
  );
  process.exit(1);
}

/*
Lector de exámenes. Sin PROCESADOR_URL, esta instancia encola pero no procesa la cola. La base
es la misma en local y en Railway, así que una sola instancia debe tener la URL: si la tienen
dos, sus despachadores compiten por la cola. Desde el Paso 7 la procesa la API de Railway. Con
la URL, la clave es obligatoria.
*/
if (process.env.PROCESADOR_URL && !process.env.PROCESADOR_API_KEY) {
  console.error(
    'Falta PROCESADOR_API_KEY: con PROCESADOR_URL definida, la API necesita la clave del Procesador. ' +
    'Definela en el .env local o en el panel "Variables" de Railway antes de arrancar la API.'
  );
  process.exit(1);
}

/*
Worker de la GPU (Paso 9): el token con que el worker del PC llama a /api_nutrilink/worker_gpu.
Es obligatorio, como las variables de R2: esos endpoints entregan URLs firmadas de archivos
clínicos, así que ninguna instancia arranca sin él. El mismo valor va en Railway, en el .env local
y en el del worker. El formato descarta un valor de prueba y las comillas o espacios que se cuelan
al pegarlo, que harían fallar la comparación sin decir por qué.
*/
const FORMATO_WORKER_GPU_TOKEN = /^[A-Za-z0-9_-]{32,}$/;

if (!FORMATO_WORKER_GPU_TOKEN.test(process.env.WORKER_GPU_TOKEN || '')) {
  console.error(
    'Falta WORKER_GPU_TOKEN o no tiene el formato esperado: al menos 32 caracteres, solo letras, números, "-" o "_". ' +
    'Definelo en el .env local o en el panel "Variables" de Railway antes de arrancar la API.'
  );
  process.exit(1);
}

module.exports = {
    PORT: process.env.PORT,
    DB_HOST: process.env.DB_HOST,
    DB_USER: process.env.DB_USER,
    DB_PASSWORD: process.env.DB_PASSWORD,
    DB_NAME: process.env.DB_NAME,
    DB_PORT: process.env.DB_PORT,
    // Variables para Cloudflare R2
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ENDPOINT: process.env.R2_ENDPOINT,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
    // Duración de las URLs prefirmadas, en minutos. Son bearer tokens: cortas a propósito.
    R2_EXPIRACION_SUBIDA_MIN: Number(process.env.R2_EXPIRACION_SUBIDA_MIN) || 10,
    R2_EXPIRACION_DESCARGA_MIN: Number(process.env.R2_EXPIRACION_DESCARGA_MIN) || 5,
    // Variables para JWT
    JWT_SECRET: process.env.JWT_SECRET,
    // Duración de los tokens.
    JWT_EXPIRACION_PACIENTE: process.env.JWT_EXPIRACION_PACIENTE || '24h',
    JWT_EXPIRACION_NUTRICIONISTA: process.env.JWT_EXPIRACION_NUTRICIONISTA || '24h',
    JWT_EXPIRACION_ADMIN: process.env.JWT_EXPIRACION_ADMIN || '8h',
    // Variables ETPay.
    ETPAY_API_URL: process.env.ETPAY_API_URL,
    ETPAY_PMT_URL: process.env.ETPAY_PMT_URL,
    ETPAY_MERCHANT_CODE: process.env.ETPAY_MERCHANT_CODE,
    ETPAY_API_TOKEN: process.env.ETPAY_API_TOKEN,
    // Variables del lector de exámenes (ver la validación de arriba).
    PROCESADOR_URL: process.env.PROCESADOR_URL,
    PROCESADOR_API_KEY: process.env.PROCESADOR_API_KEY,
    // Token del worker de la GPU (ver la validación de arriba).
    WORKER_GPU_TOKEN: process.env.WORKER_GPU_TOKEN,
    // TVariables del SDK Node.js (LiveKit) para las videollamadas.
    LIVEKIT_URL: process.env.LIVEKIT_URL,
    LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET
};