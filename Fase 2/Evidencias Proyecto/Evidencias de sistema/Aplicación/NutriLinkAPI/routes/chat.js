const express = require('express');
const router = express.Router();
const pool = require('../db/db');
const { verificarToken } = require('../middlewares/auth.js');

/*
Endpoints
01: GET conversaciones del nutricionista y paciente por orden de fecha del último mensaje
02: GET obtener historial de chat con un contraparte (nutricionista o paciente)
*/

// 01: GET conversaciones del nutricionista y paciente por orden de fecha del último mensaje
router.get('/', verificarToken, async (req, res) => {
  try {
    const u = req.usuario;

    if (u.rol === 'nutricionista') {
      const { rows } = await pool.query(
        `SELECT * FROM (
           SELECT DISTINCT ON (m.id_paciente)
                  m.id_paciente,
                  p.primer_nombre,
                  p.apellido_paterno,
                  m.contenido AS ultimo_mensaje,
                  m.emisor    AS ultimo_emisor,
                  m.creado_en AS ultima_fecha
           FROM mensaje m
           JOIN paciente p ON p.id_paciente = m.id_paciente
           WHERE m.id_nutricionista = $1
           ORDER BY m.id_paciente, m.creado_en DESC, m.id DESC
         ) ultimos
         ORDER BY ultima_fecha DESC`,
        [u.id_nutricionista]
      );
      return res.json(rows);
    }

    if (u.rol === 'paciente') {
      const { rows } = await pool.query(
        `SELECT DISTINCT ON (id_nutricionista)
                id_nutricionista,
                contenido AS ultimo_mensaje,
                emisor    AS ultimo_emisor,
                creado_en AS ultima_fecha
         FROM mensaje
         WHERE id_paciente = $1
         ORDER BY id_nutricionista, creado_en DESC, id DESC`,
        [u.id_paciente]
      );
      return res.json(rows);
    }

    res.status(403).json({ error: 'Rol no permitido' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// 02. GET obtener historial de chat con un contraparte (nutricionista o paciente)
router.get('/:idContraparte', verificarToken, async (req, res) => {
  try {
    const u = req.usuario;
    const esNutri = u.rol === 'nutricionista';
    const miId = esNutri ? u.id_nutricionista : u.id_paciente;

    const idContraparte = Number(req.params.idContraparte);
    if (!Number.isInteger(idContraparte)) {
      return res.status(400).json({ error: 'Id inválido' });
    }
    const idNutricionista = esNutri ? miId : idContraparte;
    const idPaciente = esNutri ? idContraparte : miId;

    // Misma validación de vínculo que en unirse_chat
    const vinculo = await pool.query(
      'SELECT 1 FROM cita WHERE nutricionista_id_nutricionista = $1 AND paciente_id_paciente = $2 LIMIT 1',
      [idNutricionista, idPaciente]
    );
    if (vinculo.rows.length === 0) {
      return res.status(403).json({ error: 'Sin vínculo' });
    }

    // Los últimos 50 msj del más antiguo al más nuevo
    const { rows } = await pool.query(
      `SELECT * FROM (
         SELECT * FROM mensaje
         WHERE id_nutricionista = $1 AND id_paciente = $2
         ORDER BY creado_en DESC, id DESC
         LIMIT 50
       ) ultimos
       ORDER BY creado_en ASC, id ASC`,
      [idNutricionista, idPaciente]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error del servidor' });
  }
});

module.exports = router;