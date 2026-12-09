const express = require('express');
const { AccessToken } = require('livekit-server-sdk');
const pool = require('../db/db');
const { verificarToken, verificarRol } = require('../middlewares/auth.js');
const router = express.Router();

/*
Endpoints
01. POST: Devuelve { url, token, sala } para unirse a la videollamada con esa persona
*/

// 01. POST: Devuelve { url, token, sala } para unirse a la videollamada con esa persona
router.post('/:idContraparte', verificarToken, async (req, res) => {
  try {
    const u = req.usuario;
    const esNutri = u.rol === 'nutricionista';
    const miId = esNutri ? u.id_nutricionista : u.id_paciente;
    const idOtro = Number(req.params.idContraparte);

    if (!Number.isInteger(idOtro)) {
      return res.status(400).json({ error: 'Id inválido' });
    }

    // Misma regla del chat, la pareja (nutri, paciente) debe tener una cita
    const idNutri = esNutri ? miId : idOtro;
    const idPaciente = esNutri ? idOtro : miId;

    const { rows } = await pool.query(
      'SELECT 1 FROM cita WHERE nutricionista_id_nutricionista = $1 AND paciente_id_paciente = $2 LIMIT 1',
      [idNutri, idPaciente]
    );
    if (rows.length === 0) {
      return res.status(403).json({ error: 'Sin vínculo' });
    }

    // Una sala fija por pareja; LiveKit la crea sola cuando entra la primera persona
    const sala = `consulta_${idNutri}_${idPaciente}`;

    const at = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity: `${u.rol}_${miId}`,   // único por usuario; viene del JWT
        ttl: '10m'                      // tiempo para usar el token y entrar
      }
    );
    at.addGrant({
      roomJoin: true,
      room: sala,
      canPublish: true,
      canSubscribe: true
    });

    const token = await at.toJwt();
    res.json({ url: process.env.LIVEKIT_URL, token, sala });
  } catch (err) {
    console.error('Error videollamada:', err.message);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;