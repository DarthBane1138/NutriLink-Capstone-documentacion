const express = require('express');
const router = express.Router();

const pool = require('../db/db.js');
const { verificarToken, verificarRol } = require('../middlewares/auth.js');
const { verificarAccesoPaciente } = require('../middlewares/acceso.js');

/*
Endpoints del resumen del paciente para la consulta: un texto breve que escribe un LLM en el PC
(qwen3:8b en Ollama) con la ficha del paciente, y que el nutricionista pide con un botón.

La Web solo pide y consulta. La cola está en la base (paciente_resumen y sus funciones fn_*): el
proceso local del PC toma los pedidos y devuelve el texto por /worker_gpu/resumen_paciente
(routes/workerGpu.js). Solo el nutricionista vinculado al paciente, con los mismos middlewares de
los exámenes; su id sale del token, nunca de la petición.

Endpoints
01. POST /:id_paciente     Pide un resumen (lo encola) o devuelve el pedido abierto
02. GET  /:id_paciente     El último pedido y el texto del último resumen listo
*/

const nutricionistaDelPaciente = [
  verificarToken,
  verificarRol('nutricionista'),
  verificarAccesoPaciente([['params', 'id_paciente']])
];

function responderError(res, codigo, mensaje) {
  return res.status(codigo).json({ status: 'error', mensaje });
}

// De los errores de PostgreSQL se registran el código y el mensaje, nunca el detail.
function responderErrorBase(res, error, contexto) {
  console.error(`Resumen del paciente: error al ${contexto}:`, error?.code || '', error?.message || error);
  return responderError(res, 500, 'Error del servidor.');
}

/*
01. POST Pide un resumen del paciente: queda en cola hasta que lo tome el proceso local. Si este
nutricionista ya tiene un pedido abierto (en cola o en curso) para el paciente, devuelve ese:
pedirlo dos veces no es un error. Antes, la base cierra como tiempo_agotado un pedido en curso de
más de 5 min. Responde 202, como /examen/procesar: el resumen llega después.

Caso de uso: el botón «Generar resumen» del modal del paciente, en la Web (Paso 4).
*/
router.post('/:id_paciente', nutricionistaDelPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;

  try {
    const { rows } = await pool.query(
      'SELECT * FROM fn_pedir_resumen_paciente($1, $2);',
      [idPaciente, req.usuario.id_nutricionista]
    );
    if (rows.length === 0) {
      return responderError(res, 404, 'Paciente no encontrado.');
    }

    const { id_paciente_resumen, estado, nuevo } = rows[0];
    return res.status(202).json({
      status: 'ok',
      mensaje: nuevo ? 'Resumen pedido: queda en cola.' : 'Ya había un pedido abierto: se devuelve ese.',
      resumen: { id_paciente_resumen, estado, nuevo }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'pedir el resumen');
  }
});

/*
02. GET El último pedido de este nutricionista para el paciente (estado, fecha y falla) y el texto
del último resumen listo, que puede ser de un pedido anterior: un pedido nuevo en curso o fallido
no oculta el resumen anterior. Si nunca se pidió, resumen: null, que para el modal es un estado
más, no un error. fecha_pedido y fecha_texto son instantes en UTC y salen con Z, como en
/examen/resumen.

fecha_hora_cita_texto es la cita del texto que se muestra (Paso 6): la del pedido automático, que
la toma encola en la ventana de la cita, o la del botón si se pidió dentro de esa ventana. Va tal
cual la entrega la base, como texto YYYY-MM-DDTHH:MI en hora civil de Chile y sin Z, porque no es
un instante. Es null si ese resumen no tiene cita o si todavía no hay texto.

Caso de uso: el modal del paciente en la Web, al abrirse y cada 5 s mientras el pedido está en cola
o en curso (Paso 4).
*/
router.get('/:id_paciente', nutricionistaDelPaciente, async (req, res) => {
  const { idPaciente } = req.accesoPaciente;

  try {
    const { rows } = await pool.query(
      'SELECT * FROM fn_ultimo_resumen_paciente($1, $2);',
      [idPaciente, req.usuario.id_nutricionista]
    );
    const ultimo = rows[0];
    if (!ultimo) {
      return res.status(200).json({ status: 'ok', resumen: null });
    }

    return res.status(200).json({
      status: 'ok',
      resumen: {
        id_paciente_resumen: ultimo.id_paciente_resumen,
        estado: ultimo.estado,
        fecha_pedido: ultimo.fecha_pedido,
        falla: ultimo.codigo_falla ? { codigo: ultimo.codigo_falla, mensaje: ultimo.mensaje_falla } : null,
        texto: ultimo.texto,
        modelo: ultimo.modelo,
        version_prompt: ultimo.version_prompt,
        fecha_texto: ultimo.fecha_texto,
        fecha_hora_cita_texto: ultimo.fecha_hora_cita_texto
      }
    });
  } catch (error) {
    return responderErrorBase(res, error, 'consultar el último resumen');
  }
});

module.exports = router;
