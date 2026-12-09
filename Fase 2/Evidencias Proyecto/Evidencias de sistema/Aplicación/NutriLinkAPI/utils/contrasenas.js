const bcrypt = require('bcryptjs');

// Genera el hash que se guarda en la base, con el mismo costo que usa el nutricionista.
async function hashear(textoPlano) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(textoPlano, salt);
}

// Compara la contraseña ingresada con el hash almacenado.
async function comparar(textoPlano, almacenada) {
  if (typeof textoPlano !== 'string' || typeof almacenada !== 'string') {
    return false;
  }

  return bcrypt.compare(textoPlano, almacenada);
}

module.exports = { hashear, comparar };
