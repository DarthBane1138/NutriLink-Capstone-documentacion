const pool = require('../db/db.js');
const { obtenerIdDePeticion } = require('./auth.js');

/*
Verifica que quien llama tenga derecho sobre los datos de un paciente.

Se usa siempre después de verificarToken y es distinto de verificarIdPropio: aquel, con
rolesLibres, deja pasar a cualquier nutricionista sin mirar el id. Para exámenes médicos
eso no alcanza, porque el endpoint entrega URLs firmadas a archivos clínicos. Acá el
nutricionista tiene que estar efectivamente vinculado con ese paciente.

El vínculo se define igual que en fn_obtener_pacientes_por_nutricionista: existe al menos
una fila en cita que los relacione. Así los pacientes cuyos exámenes puede tocar son
exactamente los que ve en su listado. Incluye citas canceladas, que es deliberado: si
atendió a alguien alguna vez, conserva el acceso a sus exámenes.

Este middleware vive fuera de auth.js para que ese archivo siga sin depender de pg.
*/
function verificarAccesoPaciente(fuentes) {
  return async (req, res, next) => {
    const rol = req.usuario?.rol;
    const idPaciente = Number(obtenerIdDePeticion(req, fuentes));

    if (!Number.isInteger(idPaciente)) {
      return res.status(400).json({
        status: 'error',
        mensaje: 'Falta o es inválido el identificador del paciente.'
      });
    }

    if (rol === 'paciente') {
      if (idPaciente !== Number(req.usuario.id_paciente)) {
        return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
      }
      req.accesoPaciente = { idPaciente, rol };
      return next();
    }

    if (rol === 'nutricionista') {
      try {
        const { rowCount } = await pool.query(
          `SELECT 1
             FROM cita
            WHERE paciente_id_paciente = $1
              AND nutricionista_id_nutricionista = $2
            LIMIT 1;`,
          [idPaciente, req.usuario.id_nutricionista]
        );

        if (rowCount === 0) {
          return res.status(403).json({
            status: 'error',
            mensaje: 'El paciente no está vinculado a este nutricionista.'
          });
        }

        req.accesoPaciente = { idPaciente, rol };
        return next();
      } catch (error) {
        console.error('Error al verificar el vínculo con el paciente:', error.message);
        return res.status(500).json({ status: 'error', mensaje: 'Error del servidor.' });
      }
    }

    return res.status(403).json({ status: 'error', mensaje: 'No autorizado para este recurso.' });
  };
}

module.exports = { verificarAccesoPaciente };
