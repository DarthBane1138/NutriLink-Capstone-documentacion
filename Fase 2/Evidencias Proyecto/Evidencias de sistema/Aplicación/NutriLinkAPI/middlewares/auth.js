const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { JWT_SECRET, WORKER_GPU_TOKEN } = require('../config.js');

function verificarToken(req, res, next) {
  const authHeader = req.headers['authorization']; // "Bearer ff..."

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'error',
      mensaje: 'Token no proporcionado o formato inválido.'
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.usuario = payload; // { id_nutricionista, correo, rol }
    next(); // deja continuar hacia el controlador real
  } catch (error) {
    return res.status(401).json({
      status: 'error',
      mensaje: 'Token inválido o expirado.'
    });
  }
}

// Nombre del dato que identifica a cada rol dentro del token
const CLAIM_POR_ROL = {
  paciente: 'id_paciente',
  nutricionista: 'id_nutricionista'
};

// Busca el id en la petición, probando cada origen en orden hasta encontrarlo
function obtenerIdDePeticion(req, fuentes) {
  for (const [origen, campo] of fuentes) {
    const valor = (req[origen] || {})[campo];
    if (valor !== undefined && valor !== null && valor !== '') {
      return valor;
    }
  }
  return undefined;
}

/*
Verifica que el id que viene en la petición sea el del propio usuario autenticado.
Se usa siempre después de verificarToken.

  rolDueno    rol al que pertenece ese id: 'paciente' o 'nutricionista'
  fuentes     dónde buscar el id, en orden. Ej: [['params', 'id_paciente'], ['query', 'pacienteId']]
  rolesLibres roles que pueden consultar cualquier id. Ej: el nutricionista sobre sus pacientes

Responde 403 si el id no es el suyo y 400 si la petición no trae un id válido.
*/
function verificarIdPropio(rolDueno, fuentes, { rolesLibres = [] } = {}) {
  return (req, res, next) => {
    const rol = req.usuario?.rol;

    // Roles con acceso amplio: no se les compara el id
    if (rolesLibres.includes(rol)) {
      return next();
    }

    if (rol !== rolDueno) {
      return res.status(403).json({
        status: 'error',
        mensaje: 'No autorizado para este recurso.'
      });
    }

    const idPeticion = Number(obtenerIdDePeticion(req, fuentes));
    if (!Number.isInteger(idPeticion)) {
      return res.status(400).json({
        status: 'error',
        mensaje: 'Falta o es inválido el identificador de la petición.'
      });
    }

    if (idPeticion !== Number(req.usuario[CLAIM_POR_ROL[rolDueno]])) {
      return res.status(403).json({
        status: 'error',
        mensaje: 'No autorizado.'
      });
    }

    next();
  };
}

/*
Verifica que el rol del usuario autenticado esté entre los permitidos.
Se usa siempre después de verificarToken. Ej: verificarRol('nutricionista')

Responde 403 si el rol no está permitido.
*/
function verificarRol(...rolesPermitidos) {
  return (req, res, next) => {
    if (!rolesPermitidos.includes(req.usuario?.rol)) {
      return res.status(403).json({
        status: 'error',
        mensaje: 'No autorizado para este recurso.'
      });
    }
    next();
  };
}

const sha256 = (texto) => crypto.createHash('sha256').update(texto).digest();

const HASH_WORKER_GPU_TOKEN = sha256(WORKER_GPU_TOKEN);

/*
Verifica el token del worker de la GPU, el programa del PC que relee los exámenes marcados
"requiere GPU". No es un JWT ni un usuario: es un valor fijo, WORKER_GPU_TOKEN, el mismo en la
API y en el worker.

Se comparan los SHA-256 de los dos valores con timingSafeEqual: la comparación tarda lo mismo
acierte o no, y los dos lados siempre tienen el mismo largo. El token nunca se registra, y el 403
no dice en qué difiere.

Responde 401 si no viene el token y 403 si no es el correcto.
*/
function verificarTokenWorkerGpu(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      status: 'error',
      mensaje: 'Token no proporcionado o formato inválido.'
    });
  }

  const token = authHeader.slice('Bearer '.length);

  if (!crypto.timingSafeEqual(sha256(token), HASH_WORKER_GPU_TOKEN)) {
    return res.status(403).json({
      status: 'error',
      mensaje: 'Token inválido.'
    });
  }

  next();
}

module.exports = { verificarToken, verificarIdPropio, verificarRol, obtenerIdDePeticion, verificarTokenWorkerGpu };