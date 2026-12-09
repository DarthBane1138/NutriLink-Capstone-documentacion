const PLAN_GRATUITO = { nombre: 'gratuito', limitePacientes: 3 };

const PLANES = {
  starter:      { monto: 4990, limitePacientes: 10 },
  professional: { monto: 6990, limitePacientes: 35 },
  ultimate:     { monto: 14990, limitePacientes: 100 },
};

module.exports = { PLANES, PLAN_GRATUITO };