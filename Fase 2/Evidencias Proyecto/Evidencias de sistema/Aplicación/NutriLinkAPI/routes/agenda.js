const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')

const bodyParser = require('body-parser');
const {verificarToken, verificarIdPropio} = require('../middlewares/auth.js')

app.use(express.json())
app.use(bodyParser.json());

/*
ENDPOINTS NUTRICIONISTA
01. POST para registrar la disponibilidad de horas
02. PATCH para cancelar disponibilidad (de a una)
03. GET Obtener disponibilidades nutricionistas
04. PATCH para actualizar el estado a cita
ENDPOINTS PACIENTE
05. POST Obtener disponibilidades nutricionistas para paciente
06. POST para que paciente solicite hora con nutricionista
07. POST para que paciente solicite cita con nutricionista
08. GET para obtener citas de paciente con estado
09. GET obtener historial de citas de Nutricionista
10. POST obtener historial citas paciente con respectivo nutricionista
11. PATCH paciente cancela cita
12. POST para notificar paciente/nutricionista sobre cancelación
13. POST para confirmar cancelación cita paciente/nutricionista
14. GET para obtener horas nutricionista/fecha
15. GET Obtener agenda nutricionista
16. PATCH Nutricionista cancela cita
17. PATCH completar cita
18. PATCH confirmar solicitud de cita
*/

// ENDPOINTS NUTRICIONISTA

// 01. PATCH para sincronizar  disponibilidad de horas
router.patch('/registrar_disponibilidad', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { fecha, horas, id_centro } = req.body;

  // Validaciones
  if (!id_nutricionista) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del nutricionista es obligatorio.'
    });
  }

  if (!fecha) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'La fecha es obligatoria.'
    });
  }

  if (!Array.isArray(horas)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El campo horas debe ser un arreglo.'
    });
  }

  if (!id_centro) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del centro de atención es obligatorio.'
    });
  }

  try {
    // Verificar que el nutricionista existe
    const validaNutricionista = await pool.query(
      'SELECT 1 FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (validaNutricionista.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'El nutricionista no existe.'
      });
    }

    // Llamar función con 4 parámetros incluyendo id_centro
    const result = await pool.query(
      'SELECT fn_sincronizar_disponibilidad($1, $2, $3::TEXT[], $4) AS mensaje;',
      [id_nutricionista, fecha, horas, id_centro]
    );

    return res.status(200).json({
      status: 'ok',
      mensaje: result.rows[0].mensaje
    });

  } catch (error) {
    console.error('Error al sincronizar disponibilidades:', error.stack || error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al sincronizar disponibilidades.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 02. PATCH para cancelar disponibilidad (de a una)
router.patch('/cancelar_disponibilidad', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const { id_disponibilidad } = req.body;

  if (!id_disponibilidad) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere el id_disponibilidad.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_cancelar_disponibilidad($1) AS mensaje;`,
      [id_disponibilidad]
    );

    const mensaje = result.rows[0].mensaje;

    // Manejamos según el mensaje recibido desde la función
    if (mensaje === 'Disponibilidad no encontrada.') {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje === 'La disponibilidad ya se encuentra cancelada.') {
      return res.status(409).json({ status: 'error', mensaje });
    }

    // Si se eliminó o se canceló correctamente
    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al cancelar disponibilidad:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al cancelar disponibilidad.'
    });
  }
});

// 03. GET Obtener disponibilidades nutricionistas
// El paciente puede consultar la disponibilidad de cualquier nutricionista; el nutricionista, solo la suya
router.get('/disponibilidad_nutricionista/:id', verificarToken, verificarIdPropio('nutricionista', [['params', 'id']], { rolesLibres: ['paciente'] }), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  const id_nutricionista = parseInt(req.params.id, 10);

  if (isNaN(id_nutricionista)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del nutricionista debe ser un número válido.'
    });
  }

  try {
    // Verificar si el nutricionista existe
    const existe = await pool.query(
      'SELECT 1 FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (existe.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    // Obtener disponibilidades
    const result = await pool.query(
      `SELECT * FROM fn_obtener_disponibilidad_nutricionista($1);`,
      [id_nutricionista]
    );

    if (result.rowCount === 0) {
      return res.status(200).json({
        status: 'ok',
        mensaje: 'Nutricionista no tiene horas disponibles.'
      });
    }

    return res.status(200).json({
      status: 'ok',
      disponibilidades: result.rows
    });

  } catch (error) {
    console.error('Error al obtener disponibilidades:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener disponibilidades.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 04. PATCH para actualizar el estado a cita
router.patch('/actualizar_estado_cita', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const { id_paciente, id_nutricionista, fecha_hora, nuevo_estado } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora || !nuevo_estado) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista, fecha_hora y nuevo_estado.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_actualizar_estado_cita($1, $2, $3, $4) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora, nuevo_estado]
    );

    const mensaje = result.rows[0].mensaje;

    // Clasificar respuesta por mensaje devuelto
    if (mensaje.includes('no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Solo se pueden actualizar') || mensaje.includes('El nuevo estado')) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al actualizar estado de cita:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al actualizar estado de la cita.'
    });
  }
});

// ENDPOINTS PACIENTE

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 05. POST Obtener disponibilidades nutricionistas para paciente
router.post('/disponibilidades_visibles', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const { id_nutricionista, id_paciente } = req.body;

  if (!id_nutricionista || !id_paciente) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_nutricionista e id_paciente.'
    });
  }

  try {
    // Validar existencia del nutricionista
    const nutricionistaExiste = await pool.query(
      'SELECT 1 FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (nutricionistaExiste.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    // Validar existencia del paciente
    const pacienteExiste = await pool.query(
      'SELECT 1 FROM paciente WHERE id_paciente = $1',
      [id_paciente]
    );

    if (pacienteExiste.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Paciente no encontrado.'
      });
    }

    // Obtener disponibilidades visibles
    const result = await pool.query(
      `SELECT * FROM fn_obtener_disponibilidades_visibles($1, $2);`,
      [id_nutricionista, id_paciente]
    );

    return res.status(200).json({
      status: 'ok',
      disponibilidades: result.rows
    });

  } catch (error) {
    console.error('Error al obtener disponibilidades visibles:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener disponibilidades.'
    });
  }
});

// 06. POST para que paciente solicite hora con nutricionista
router.post('/solicitar_cita', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const {
    id_paciente,
    id_disponibilidad,
    motivo_consulta,
    notas,
    id_centro
  } = req.body;

  if (!id_paciente || !id_disponibilidad || !id_centro) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_disponibilidad e id_centro.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_solicitar_cita($1, $2, $3, $4, $5) AS mensaje;`,
      [
        id_paciente,
        id_disponibilidad,
        id_centro,
        motivo_consulta ?? null,
        notas ?? null
      ]
    );

    const mensaje = result.rows[0].mensaje;

    if (mensaje.includes('no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (
      mensaje.includes('no está disponible') ||
      mensaje.includes('Ya tienes una cita')
    ) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al solicitar cita:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al solicitar la cita.'
    });
  }
});

// 07. POST para que paciente solicite cita con nutricionista
// Acción del paciente sobre su propia agenda: el nutricionista usa /solicitar_cita
router.post(
  '/paciente_solicitar_cita',
  verificarToken,
  verificarIdPropio('paciente', [['body', 'id_paciente']]),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const {
    id_paciente,
    id_disponibilidad,
    id_centro,
    motivo_consulta
  } = req.body;

  // Validación básica
  if (!id_paciente || !id_disponibilidad || !id_centro) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_disponibilidad e id_centro.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_paciente_solicitar_cita($1, $2, $3, $4) AS mensaje;`,
      [
        id_paciente,
        id_disponibilidad,
        id_centro,
        motivo_consulta ?? null
      ]
    );

    const mensaje = result.rows[0].mensaje;

    if (mensaje.includes('no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (
      mensaje.includes('no está disponible') ||
      mensaje.includes('Ya tienes una cita')
    ) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al solicitar cita:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al solicitar la cita.'
    });
  }
});

// 08. GET para obtener citas de paciente con estado
router.get(
  '/citas_paciente/:id',
  verificarToken,
  verificarIdPropio('paciente', [['params', 'id']], { rolesLibres: ['nutricionista'] }),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    // Verificar si el paciente existe
    const pacienteExiste = await pool.query(
      'SELECT 1 FROM paciente WHERE id_paciente = $1',
      [id_paciente]
    );

    if (pacienteExiste.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Paciente no encontrado.'
      });
    }

    // Obtener citas. fecha_hora es hora de Chile: va como texto sin Z, para que el cliente no la
    // convierta como si fuera UTC.
    const result = await pool.query(
      `SELECT to_char(fecha_hora, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora, estado, nutricionista_nombre,
              motivo_consulta, hecho_relevante, id_nutricionista, nombre_centro
         FROM fn_obtener_citas_paciente($1);`,
      [id_paciente]
    );

    return res.status(200).json({
      status: 'ok',
      citas: result.rows
    });

  } catch (error) {
    console.error('Error al obtener citas del paciente:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener citas.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 09. GET obtener historial de citas de Nutricionista
router.get('/historial_citas/:id_nutricionista', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  const id_nutricionista = parseInt(req.params.id_nutricionista, 10);

  if (isNaN(id_nutricionista)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del nutricionista debe ser un número válido.'
    });
  }

  try {
    // Verificar si el nutricionista existe
    const existe = await pool.query(
      'SELECT 1 FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (existe.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    // Obtener historial de citas. fecha_hora es hora de Chile: va como texto sin Z.
    const result = await pool.query(
      `SELECT to_char(fecha_hora, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora, estado, paciente_nombre,
              motivo_consulta, hecho_relevante
         FROM fn_obtener_historial_citas_nutricionista($1);`,
      [id_nutricionista]
    );

    return res.status(200).json({
      status: 'ok',
      citas: result.rows
    });

  } catch (error) {
    console.error('Error al obtener historial de citas:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener historial de citas.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 10. POST obtener historial citas paciente con respectivo nutricionista
router.post('/historial_citas_paciente_nutricionista', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const { id_nutricionista, id_paciente } = req.body;

  // Validaciones diferenciadas
  if (!id_nutricionista && !id_paciente) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_nutricionista e id_paciente.'
    });
  }

  if (!id_nutricionista) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere id_nutricionista.'
    });
  }

  if (!id_paciente) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere id_paciente.'
    });
  }

  try {
    // Validar existencia de nutricionista
    const nutricionistaExiste = await pool.query(
      'SELECT 1 FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (nutricionistaExiste.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    // Validar existencia de paciente
    const pacienteExiste = await pool.query(
      'SELECT 1 FROM paciente WHERE id_paciente = $1',
      [id_paciente]
    );

    if (pacienteExiste.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Paciente no encontrado.'
      });
    }

    // Ejecutar función. fecha_hora es hora de Chile: va como texto sin Z.
    const result = await pool.query(
      `SELECT to_char(fecha_hora, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora, estado, paciente_nombre,
              motivo_consulta, hecho_relevante, nutricionista_nombre, nutricionista_correo
         FROM fn_obtener_historial_citas_nutricionista_paciente($1, $2);`,
      [id_nutricionista, id_paciente]
    );

    return res.status(200).json({
      status: 'ok',
      citas: result.rows
    });

  } catch (error) {
    console.error('Error al obtener historial filtrado de citas:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener historial filtrado de citas.'
    });
  }
});

// 11. PATCH paciente cancela cita
// Acción del paciente sobre su propia agenda: el nutricionista usa /cancelar_cita_nutricionista
router.patch(
  '/cancelar_cita_paciente',
  verificarToken,
  verificarIdPropio('paciente', [['body', 'id_paciente']]),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const { id_paciente, id_nutricionista, fecha_hora } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista y fecha_hora.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_cancelar_cita_paciente($1, $2, $3) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora]
    );

    const mensaje = result.rows[0].mensaje;

    // Clasificar respuesta por contenido del mensaje
    if (mensaje.includes('paciente no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('nutricionista no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('No existe cita') || mensaje.includes('hora especificada')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Solo se pueden cancelar')) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al cancelar cita por paciente:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al cancelar la cita por parte del paciente.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 12. POST para notificar paciente/nutricionista sobre cancelación
router.post('/notificaciones_cancelacion', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const { id_usuario, rol } = req.body;

  // Validación básica
  if (!id_usuario) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Falta el campo id_usuario.'
    });
  }

  if (!rol) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Falta el campo rol.'
    });
  }

  try {
    // fecha_hora es hora de Chile: va como texto sin Z.
    const result = await pool.query(
      `SELECT id_paciente, id_nutricionista, to_char(fecha_hora, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora,
              estado, motivo_consulta, hecho_relevante, contraparte_nombre
         FROM fn_obtener_notificaciones_cancelacion($1, $2);`,
      [id_usuario, rol]
    );

    return res.status(200).json({
      status: 'ok',
      notificaciones: result.rows
    });

  } catch (error) {
    console.error('Error al obtener notificaciones:', error);

    const mensaje = error.message;

    if (mensaje.includes('Paciente no encontrado')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Nutricionista no encontrado')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Rol inválido')) {
      return res.status(400).json({ status: 'error', mensaje });
    }

    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener notificaciones.'
    });
  }
});

// 13. POST para confirmar cancelación cita paciente/nutricionista
router.patch('/confirmar_notificacion_cancelacion', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  /*
  El rol y el id propio salen del token; el de la contraparte viene en el body.
  El rol nunca se toma del body: lo envía el cliente y no prueba nada.
  */
  const rol = req.usuario.rol;
  const id_paciente = rol === 'paciente' ? req.usuario.id_paciente : req.body.id_paciente;
  const id_nutricionista = rol === 'nutricionista' ? req.usuario.id_nutricionista : req.body.id_nutricionista;
  const { fecha_hora } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista y fecha_hora.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_confirmar_notificacion_cancelacion($1, $2, $3, $4) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora, rol]
    );

    const mensaje = result.rows[0].mensaje;

    // Clasificación específica por contenido del mensaje
    if (mensaje.includes('paciente especificado no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('nutricionista especificado no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('No existe cita con esa fecha')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('No existe una cita que coincida exactamente con la hora')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Rol inválido')) {
      return res.status(400).json({ status: 'error', mensaje });
    }

    if (
      mensaje.includes('ya fue confirmada') ||
      mensaje.includes('no requiere confirmación')
    ) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    // Caso exitoso
    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al confirmar notificación:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al confirmar notificación de cancelación.'
    });
  }
});

// 14. GET para obtener horas nutricionista/fecha
router.post('/disponibilidad_por_fecha', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { fecha, id_centro } = req.body;

  if (!id_nutricionista || !fecha || !id_centro) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_nutricionista, fecha e id_centro.'
    });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM fn_obtener_horas_disponibles_por_fecha($1, $2, $3);',
      [id_nutricionista, fecha, id_centro]
    );

    const horas = result.rows.map(row => ({
      hora: row.hora,
      estado: row.estado
    }));

    return res.status(200).json({
      status: 'ok',
      horas: horas
    });

  } catch (error) {
    console.error('Error al obtener horas disponibles:', error);

    if (error.message.includes('Nutricionista no encontrado')) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener horas disponibles.'
    });
  }
});

// 15. GET Obtener agenda nutricionista
router.get('/citas_nutricionista/:id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  const id_nutricionista = parseInt(req.params.id, 10);

  if (isNaN(id_nutricionista)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del nutricionista debe ser un número válido.'
    });
  }

  if (id_nutricionista !== req.usuario.id_nutricionista) {
    return res.status(401).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    const result = await pool.query(
      `SELECT * FROM fn_obtener_citas_nutricionista($1);`,
      [id_nutricionista]
    );

    return res.status(200).json({
      status: 'ok',
      citas: result.rows
    });

  } catch (error) {
    console.error('Error al obtener citas del nutricionista:', error);

    if (error.message.includes('Nutricionista no encontrado')) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no encontrado.'
      });
    }

    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener citas del nutricionista.'
    });
  }
});

// 16. PATCH Nutricionista cancela cita
router.patch('/cancelar_cita_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { id_paciente, fecha_hora } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista y fecha_hora.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_cancelar_cita_nutricionista($1, $2, $3) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora]
    );

    const mensaje = result.rows[0].mensaje;

    // Clasificar respuesta por contenido del mensaje
    if (mensaje.includes('paciente no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('nutricionista no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('No existe cita') || mensaje.includes('hora especificada')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Solo se pueden cancelar')) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al cancelar cita por nutricionista:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al cancelar la cita por parte del nutricionista.'
    });
  }
});

// 17. PATCH completar cita
router.patch('/completar_cita_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { id_paciente, fecha_hora } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista y fecha_hora.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_completar_cita($1, $2, $3) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora]
    );

    const mensaje = result.rows[0].mensaje;

    // Clasificar errores según el contenido del mensaje
    if (mensaje.includes('paciente no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('nutricionista no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('No existe cita')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('Solo se pueden marcar como completadas')) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al completar cita por nutricionista:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al completar la cita.'
    });
  }
});

// 18. PATCH confirmar solicitud de cita
router.patch('/confirmar_solicitud_cita', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'PATCH, OPTIONS');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { id_paciente, fecha_hora } = req.body;

  // Validación básica
  if (!id_paciente || !id_nutricionista || !fecha_hora) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requieren id_paciente, id_nutricionista y fecha_hora.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_confirmar_solicitud_cita($1, $2, $3) AS mensaje;`,
      [id_paciente, id_nutricionista, fecha_hora]
    );

    const mensaje = result.rows[0].mensaje;

    if (mensaje.includes('no existe')) {
      return res.status(404).json({ status: 'error', mensaje });
    }

    if (mensaje.includes('no se encuentra en estado')) {
      return res.status(409).json({ status: 'error', mensaje });
    }

    return res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    console.error('Error al confirmar solicitud de cita:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al confirmar la solicitud de cita.'
    });
  }
});

app.use(router);
module.exports = router