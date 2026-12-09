const pool = require('../db/db')
const { PLANES, PLAN_GRATUITO } = require('../utils/planes.js');

async function verificarLimitePacientes(req, res, next) {
  const idNutri = req.usuario.id_nutricionista;

  try {
    // 1) Planes pagados vigentes (los que ya confirmó el webhook y no han vencido)
    const { rows: vigentes } = await pool.query(
      `SELECT DISTINCT plan FROM subscripcion
       WHERE id_nutricionista = $1
         AND estado = 'success'
         AND activa_hasta > NOW()`,
      [idNutri]
    );

    // 2) El límite más alto entre los vigentes; si no hay ninguno, el gratuito
    let limite = PLAN_GRATUITO.limitePacientes;
    let planActual = PLAN_GRATUITO.nombre;
    for (const { plan } of vigentes) {
      const info = PLANES[plan];
      if (info && info.limitePacientes > limite) {
        limite = info.limitePacientes;
        planActual = plan;
      }
    }

    // 3) Pacientes distintos vinculados por cita
    const { rows } = await pool.query(
      `SELECT COUNT(DISTINCT paciente_id_paciente)::int AS total
       FROM cita
       WHERE nutricionista_id_nutricionista = $1`,
      [idNutri]
    );
    const total = rows[0].total;

    // 4) Si ya llegó al tope, se corta con un código que el frontend reconoce
    if (total >= limite) {
      return res.status(403).json({
        error: 'LIMITE_PLAN',
        mensaje: `Alcanzaste el máximo de ${limite} pacientes de tu plan.`,
        plan_actual: planActual,
        limite,
        total,
      });
    }

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo verificar el límite de tu plan' });
  }
}

module.exports = verificarLimitePacientes;