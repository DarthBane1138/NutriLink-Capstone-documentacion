const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')

const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');

const { verificarToken, verificarRol, verificarIdPropio } = require('../middlewares/auth');
const verificarLimitePacientes = require('../middlewares/limitePacientes.js');
const { JWT_SECRET, JWT_EXPIRACION_PACIENTE } = require('../config.js');
const { comparar, hashear } = require('../utils/contrasenas.js');

const CAMPOS_TEXTO_ANAMNESIS = [
  'cirugias', 'vacunas', 'diuresis', 'digestion', 'apetito', 'formula_lactea', 'preferencias'
];
const CAMPOS_BOOLEANOS_ANAMNESIS = [
  'reflujo', 'acidez', 'hinchazon', 'vomitos', 'nauseas', 'cefalea', 'mareos',
  'tinnitus', 'calambres', 'ansiedad', 'lactante', 'usa_mamadera'
];
const TIPOS_ALIMENTACION = ['lme', 'formula', 'mixta', 'familiar'];
const COLUMNAS_ANAMNESIS = `
         cirugias, vacunas, diuresis, digestion,
         reflujo, acidez, hinchazon, vomitos, nauseas, cefalea, mareos, tinnitus, calambres, ansiedad,
         apetito, lactante, tipo_alimentacion, usa_mamadera, formula_lactea, preferencias`;

function textoEnviado(body, campo) {
  if (!Object.prototype.hasOwnProperty.call(body, campo) || body[campo] === null || body[campo] === undefined) {
    return null;
  }
  return String(body[campo]);
}

function booleanoEnviado(body, campo) {
  if (!Object.prototype.hasOwnProperty.call(body, campo) || body[campo] === null || body[campo] === undefined || body[campo] === '') {
    return null;
  }
  const valor = body[campo];
  if (valor === true || valor === 'true' || valor === 1 || valor === '1') return true;
  if (valor === false || valor === 'false' || valor === 0 || valor === '0') return false;
  return NaN;
}

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para agregar Paciente vinculado a Nutricionista
02. POST para login de Paciente
03. GET para obtener todos los pacientes
04. GET para obtener paciente + citas por id_paciente
05. GET para obtener los nutricionistas vinculados a un paciente
06. PATCH para modificar los datos de un paciente
07. PATCH para modificar la contraseña de un paciente
08. POST para obtener datos de la tabla antropometría
09. DELETE para borrar paciente por id_paciente
10. GET para obtener datos de pacientes para Card.
11. PATCH: Actualizar información de antecedentes del paciente
12. GET: Obtener correo y contraseña de un paciente por id
13. GET: Obtener antecedentes del paciente por ID
14. PATCH: Asignar o eliminar factor patológico para un paciente
15. GET: Obtener factor patológico de un paciente por ID
16. PATCH: Asignar o eliminar nivel de actividad física para un paciente
17. GET: Obtener nivel de actividad física de un paciente por ID
18. GET: Obtener todos los niveles de actividad física
19. PATCH: Actualizar perfil clínico completo y guardar historial (c
20. PATCH: Actualizar condición de embarazo y semanas de gestación
21. GET obtener perfil clinico
22. POST para eliminar Paciente con manejo de errores desde la BD
23. GET para OBTENER todas las fechas del historial clínico de un paciente
24. GET OBTENER un registro específico del historial clínico por paciente y fecha
*/

// 01. POST para agregar Paciente vinculado a Nutricionista
// Solo el nutricionista registra pacientes: la cuenta nunca la crea el propio paciente
router.post('/registrar', verificarToken, verificarRol('nutricionista'), verificarLimitePacientes, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const {
    rut_paciente,
    dv,
    primer_nombre,
    apellido_paterno,
    fecha_nacimiento,
    sexo,
    correo,
    segundo_nombre = null,
    apellido_materno = null,
    telefono = null
  } = req.body;

  const id_nutricionista = req.usuario.id_nutricionista; 

  try {
    /*
    La contraseña provisional es el RUT y se guarda ya hasheada: la función inserta
    el paciente y la cita en una sola operación, así que nunca queda texto plano en la base.
    */
    const contrasenaHash = await hashear(String(rut_paciente));

    const result = await pool.query(
      `SELECT fn_registrar_paciente(
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
      ) AS id_paciente;`,
      [
        rut_paciente,
        dv,
        primer_nombre,
        apellido_paterno,
        fecha_nacimiento,
        sexo,
        correo,
        id_nutricionista,
        contrasenaHash,
        segundo_nombre,
        apellido_materno,
        telefono
      ]
    );

    res.status(201).json({
      mensaje: 'Paciente y cita insertados correctamente con contraseña provisional (RUT)',
      id_paciente: result.rows[0].id_paciente
    });
  } catch (error) {
    console.error('Error al insertar paciente y cita:', error);
    res.status(500).json({
      error: 'Error al insertar paciente y vincular con nutricionista',
      detalle: error.message
    });
  }
});

// 02. POST para login de Paciente 
router.post('/login', async (req, res) => {
  const { correo, contrasena } = req.body;

  // Validaciones de campos
  if (!correo) {
    return res.status(400).json({ status: 'error', mensaje: 'Ingrese correo electrónico' });
  }

  if (!contrasena) {
    return res.status(400).json({ status: 'error', mensaje: 'Ingrese contraseña' });
  }

  try {
    const result = await pool.query(`
      SELECT id_paciente, correo, contrasena FROM paciente WHERE correo = $1
    `, [correo]);

    if (result.rows.length === 0) {
      return res.status(401).json({ status: 'error', mensaje: 'Correo no registrado' });
    }

    const usuario = result.rows[0];

    // comparar contraseñas con bcrypt
    const coincide = await comparar(contrasena, usuario.contrasena);
    if (!coincide) {
      return res.status(401).json({ status: 'error', mensaje: 'Contraseña incorrecta' });
    }

    // generar jwt token
    const token = jwt.sign(
      { id_paciente: usuario.id_paciente, correo: usuario.correo, rol: 'paciente' },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRACION_PACIENTE }
    );

    res.status(200).json({
      status: 'ok',
      mensaje: 'Autenticación exitosa',
      id_paciente: usuario.id_paciente,
      token,
      rol: 'paciente'
    });

  } catch (error) {
    console.error('Error en autenticación:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error del servidor' });
  }
});

// 03. GET para obtener todos los pacientes
router.get('/obtener_todos', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_todos_pacientes()
    `);

    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error al obtener todos los pacientes:', err.message);
    res.status(500).json({ error: 'Error al obtener pacientes' });
  }
});

// 04. GET para obtener paciente + citas por id_paciente
router.get(
  '/obtener_paciente_citas/:id_paciente',
  verificarToken,
  verificarIdPropio('paciente', [['params', 'id_paciente']], { rolesLibres: ['nutricionista'] }),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_paciente } = req.params;

  try {
    const result = await pool.query(`
      SELECT fn_obtener_paciente_y_citas($1)
    `, [parseInt(id_paciente)]);

    res.status(200).json(result.rows[0].fn_obtener_paciente_y_citas);
  } catch (err) {
    console.error('Error al obtener paciente con citas:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 05. GET para obtener los nutricionistas vinculados a un paciente
router.get(
  '/obtener_vinculo_paciente_nutri/:id_paciente',
  verificarToken,
  verificarIdPropio('paciente', [['params', 'id_paciente']], { rolesLibres: ['nutricionista'] }),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_paciente } = req.params;

  try {
    const result = await pool.query(`
      SELECT * FROM fn_vinculo_paciente_nutri($1)
    `, [parseInt(id_paciente)]);

    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error al obtener nutricionista vinculado:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 06. PATCH para modificar los datos de un paciente
router.patch(
  '/modificar',
  verificarToken,
  verificarIdPropio('paciente', [['body', 'id_paciente']], { rolesLibres: ['nutricionista'] }),
  async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const {
    id_paciente,
    primer_nombre,
    segundo_nombre,
    apellido_paterno,
    apellido_materno,
    sexo,
    fecha_nacimiento,
    telefono
  } = req.body;

  // Validación de campo obligatorio
  if (!id_paciente) {
    return res.status(400).json({ 
      status: 'error', 
      error: 'Se requiere el id del paciente para modificar.' 
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_modificar_paciente(
        $1, $2, $3, $4, $5, $6, $7, $8
      );`,
      [
        parseInt(id_paciente),
        primer_nombre ?? null,
        segundo_nombre ?? null,
        apellido_paterno ?? null,
        apellido_materno ?? null,
        sexo ?? null,
        fecha_nacimiento ?? null,
        telefono ?? null
      ]
    );

    const camposModificados = result.rows[0].fn_modificar_paciente;

    res.status(200).json({
      status: 'ok',
      mensaje: 'Datos del paciente modificados correctamente',
      campos_modificados: camposModificados
    });

  } catch (error) {
    console.error('Error al modificar paciente:', error);
    res.status(400).json({
      status: 'error',
      error: error.message || 'Error al modificar paciente'
    });
  }
});

// 07. PATCH para modificar la contraseña de un paciente
router.patch('/modificar_contrasena', verificarToken, async (req, res) => {
  // La identidad sale del token, nunca del body
  const id_paciente = req.usuario.id_paciente;
  const { contrasena_actual, contrasena_nueva } = req.body;

  if (!contrasena_actual) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Debe ingresar la contraseña actual.'
    });
  }
  if (!contrasena_nueva) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Debe ingresar una nueva contraseña.'
    });
  }

  try {
    // Obtener la contraseña almacenada del paciente
    const validacion = await pool.query(
      `SELECT contrasena FROM paciente WHERE id_paciente = $1`,
      [id_paciente]
    );
    if (validacion.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Paciente no encontrado.'
      });
    }

    // Verificar la contraseña actual con bcrypt
    const coincide = await comparar(contrasena_actual, validacion.rows[0].contrasena);
    if (!coincide) {
      return res.status(400).json({
        status: 'error',
        mensaje: 'La contraseña actual no es correcta.'
      });
    }

    // Guardar la nueva contraseña ya hasheada
    const contrasenaHash = await hashear(contrasena_nueva);
    const result = await pool.query(
      `SELECT fn_modificar_contrasena_paciente($1, $2) AS mensaje;`,
      [id_paciente, contrasenaHash]
    );
    const mensaje = result.rows[0].mensaje;
    return res.status(200).json({
      status: 'ok',
      mensaje
    });
  } catch (error) {
    console.error('Error al modificar contraseña:', error);
    return res.status(400).json({
      status: 'error',
      mensaje: 'Error al modificar contraseña.'
    });
  }
});

// 08. GET para obtener datos de la tabla antropometría
router.get('/obtener_antropometria/:id_paciente', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id_paciente, 10);

  // Validación: tipo de dato
  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" debe ser un número entero válido.',
    });
  }

  try {
    // Validar existencia del paciente
    const existePaciente = await pool.query(
      `SELECT 1 FROM paciente WHERE id_paciente = $1`,
      [id_paciente]
    );

    if (existePaciente.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `El paciente con ID ${id_paciente} no existe.`,
      });
    }

    // Buscar registros de antropometría
    const result = await pool.query(
      `SELECT * FROM antropometria WHERE paciente_id_paciente = $1 ORDER BY fecha DESC`,
      [id_paciente]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `El paciente existe pero no tiene registros de antropometría.`,
      });
    }

    res.status(200).json({
      status: 'ok',
      datos: result.rows,
    });

  } catch (err) {
    console.error('Error al obtener datos de antropometría:', err.message);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener los datos de antropometría',
    });
  }
});

// 09. DELETE para borrar paciente por id_paciente
// Web del nutricionista: desvincula al paciente de su lista (no borra sus datos)
router.delete('/borrar/:id_paciente', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const idPaciente = Number(req.params.id_paciente);
  if (!Number.isInteger(idPaciente)) {
    return res.status(400).json({ status: 'error', error: 'Identificador inválido' });
  }

  try {
    await pool.query(
      `SELECT fn_desvincular_paciente($1, $2);`,
      [idPaciente, req.usuario.id_nutricionista]
    );

    res.status(200).json({
      status: 'ok',
      mensaje: 'Paciente desvinculado correctamente'
    });
  } catch (err) {
    console.error('Error al desvincular paciente:', err.message);
    if (err.code === 'P0001') {
      return res.status(404).json({ status: 'error', error: err.message });
    }
    res.status(500).json({ status: 'error', error: 'Error al desvincular al paciente' });
  }
});

// 10. GET para obtener datos de pacientes para Card.
router.get('/perfil/:id', async (req, res) => {
  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({ error: 'ID de paciente inválido.' });
  }

  const sql = `
    SELECT
      id_paciente, 
      rut_paciente,
      dv,
      primer_nombre,
      segundo_nombre,
      apellido_paterno,
      apellido_materno,
      correo,
      telefono,
      TO_CHAR(fecha_nacimiento, 'YYYY-MM-DD') AS fechanac,
      sexo
    FROM paciente
    WHERE id_paciente = $1
  `;

  try {
    const result = await pool.query(sql, [id_paciente]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado.' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error al obtener paciente:', err);
    res.status(500).json({ error: 'Error interno del servidor.' });
  }
});

// 11. PATCH: Actualizar información de antecedentes del paciente
router.patch('/actualizar_info_antecedentes', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const {
    id_paciente,
    ocupacion,
    horario_laboral,
    conviviente,
    antecedentes_morbidos,
    antecedentes_familiares
  } = req.body;

  // Validación de existencia
  if (id_paciente === undefined || id_paciente === null) {
    return res.status(400).json({
      status: 'error',
      error: 'Se requiere el id del paciente para modificar los antecedentes.'
    });
  }

  // Validación de tipo
  const idNumerico = parseInt(id_paciente, 10);
  if (isNaN(idNumerico)) {
    return res.status(400).json({
      status: 'error',
      error: 'El valor de "id_paciente" debe ser un número entero válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_actualizar_informacion_antecedentes_paciente(
        $1, $2, $3, $4, $5, $6
      ) AS resultado;`,
      [
        idNumerico,
        ocupacion ?? null,
        horario_laboral ?? null,
        conviviente ?? null,
        antecedentes_morbidos ?? null,
        antecedentes_familiares ?? null
      ]
    );

    const respuesta = result.rows[0].resultado;

    if (respuesta.status === 'error') {
      return res.status(400).json(respuesta);
    }

    return res.status(200).json(respuesta);

  } catch (error) {
    console.error('Error al actualizar antecedentes del paciente:', error);
    res.status(500).json({
      status: 'error',
      error: 'Error interno al actualizar antecedentes del paciente'
    });
  }
});

// 12. GET: Obtener correo y contraseña de un paciente por id
router.get('/credenciales/:id', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT correo, contrasena, rut_paciente FROM paciente WHERE id_paciente = $1`,
      [id_paciente]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró ningún paciente con ID ${id_paciente}`
      });
    }

    const { correo, contrasena, rut_paciente } = result.rows[0];

    /*
    La contraseña guardada es un hash y no se puede leer. La provisional es el RUT,
    así que se deriva de ahí y solo se entrega mientras el paciente no la haya cambiado.
    */
    const contrasenaProvisional = String(rut_paciente);
    const sigueSiendoProvisional = await comparar(contrasenaProvisional, contrasena);

    return res.status(200).json({
      correo,
      contrasena: sigueSiendoProvisional ? contrasenaProvisional : null,
      contrasena_modificada: !sigueSiendoProvisional
    });

  } catch (error) {
    console.error('Error al obtener credenciales del paciente:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener credenciales.'
    });
  }
});

// 13. GET: Obtener antecedentes del paciente por ID
router.get('/antecedentes/:id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT ocupacion, horario_laboral, conviviente, antecedentes_morbidos, antecedentes_familiares
       FROM paciente
       WHERE id_paciente = $1`,
      [id_paciente]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró ningún paciente con ID ${id_paciente}`
      });
    }

    return res.status(200).json(result.rows[0]);

  } catch (error) {
    console.error('Error al obtener antecedentes del paciente:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener antecedentes.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 14. PATCH: Asignar o eliminar factor patológico para un paciente
router.patch('/actualizar_factor_patologico', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_paciente, descripcion_factor } = req.body;

  // Validación de existencia de id_paciente
  if (id_paciente === undefined || id_paciente === null) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere el id del paciente.'
    });
  }

  // Validación de tipo: id_paciente debe ser un número entero
  const idNumerico = parseInt(id_paciente, 10);
  if (isNaN(idNumerico)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" debe ser un número entero válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_asignar_factor_patologico($1, $2) AS resultado;`,
      [idNumerico, descripcion_factor ?? null]
    );

    const respuesta = result.rows[0].resultado;

    if (respuesta.status === 'error') {
      return res.status(400).json({
        status: 'error',
        mensaje: respuesta.mensaje
      });
    }

    return res.status(200).json({
      status: 'ok',
      mensaje: respuesta.mensaje
    });

  } catch (error) {
    console.error('Error al asignar factor patológico:', error.message);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al asignar factor patológico.'
    });
  }
}); // Borrar para próxima actualización

// 15. GET: Obtener factor patológico de un paciente por ID
router.get('/obtener_factor_patologico/:id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT 
         f.descripcion, 
         f.valor_factor
       FROM paciente p
       LEFT JOIN factor_patologico f ON p.id_factor_patologico = f.id_factor_patologico
       WHERE p.id_paciente = $1`,
      [id_paciente]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró ningún paciente con ID ${id_paciente}`
      });
    }

    return res.status(200).json(result.rows[0]);

  } catch (error) {
    console.error('Error al obtener factor patológico:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener el factor patológico.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 16. PATCH: Asignar o eliminar nivel de actividad física para un paciente
router.patch('/actualizar_actividad_fisica', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_paciente, descripcion_naf } = req.body;

  // Validación de existencia
  if (id_paciente === undefined || id_paciente === null) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere el id del paciente.'
    });
  }

  // Validación de tipo: id_paciente debe ser un número entero
  const idNumerico = parseInt(id_paciente, 10);
  if (isNaN(idNumerico)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" debe ser un número entero válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT fn_asignar_actividad_fisica($1, $2) AS resultado;`,
      [idNumerico, descripcion_naf ?? null]
    );

    const respuesta = result.rows[0].resultado;

    if (respuesta.status === 'error') {
      return res.status(400).json(respuesta);
    }

    return res.status(200).json(respuesta);

  } catch (error) {
    console.error('Error al asignar nivel de actividad física:', error.message);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al asignar nivel de actividad física.'
    });
  }
}); // Borrar para próxima actualización

// 17. GET: Obtener nivel de actividad física de un paciente por ID
router.get('/obtener_actividad_fisica/:id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         naf.id_actividad_fisica, 
         naf.descripcion, 
         naf.valor_naf
       FROM paciente p
       LEFT JOIN nivel_actividad_fisica naf ON p.id_actividad_fisica = naf.id_actividad_fisica
       WHERE p.id_paciente = $1`,
      [id_paciente]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró ningún paciente con ID ${id_paciente}`
      });
    }

    return res.status(200).json(result.rows[0]);

  } catch (error) {
    console.error('Error al obtener nivel de actividad física:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener el nivel de actividad física.'
    });
  }
});

// 18. GET: Obtener todos los niveles de actividad física
router.get('/niveles_actividad_fisica', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  try {
    const result = await pool.query('SELECT * FROM nivel_actividad_fisica ORDER BY id_actividad_fisica;');
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error al obtener niveles de actividad física:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener los niveles de actividad física.'
    });
  }
});

// 19. PATCH: Actualizar perfil clínico completo y guardar historial (con fecha actual)
router.patch('/actualizar_perfil_clinico', verificarToken, async (req, res) => {
  const {
    id_paciente,
    descripcion_factor,
    descripcion_naf,
    etapa_cambio_psicologico,
    medicamentos_actuales,
    notas_varias,
    condicion_embarazo,
    semana_gestacion,
  } = req.body;
  const anamnesisTexto = CAMPOS_TEXTO_ANAMNESIS.map((campo) => textoEnviado(req.body, campo));
  const anamnesisBool = CAMPOS_BOOLEANOS_ANAMNESIS.map((campo) => booleanoEnviado(req.body, campo));
  let tipoAlimentacion = textoEnviado(req.body, 'tipo_alimentacion');
  if (tipoAlimentacion !== null) tipoAlimentacion = tipoAlimentacion.trim().toLowerCase();
  if (tipoAlimentacion === '') tipoAlimentacion = null;

  // Validación básica de ID de paciente
  if (id_paciente === undefined || id_paciente === null || isNaN(parseInt(id_paciente))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" es obligatorio y debe ser un número.',
    });
  }
  const pacienteIdNum = parseInt(id_paciente);

  // Validación para semana_gestacion si se proporciona (debe ser numérico o null)
  let semanaGestacionNum = null;
  if (semana_gestacion !== undefined && semana_gestacion !== null) {
    semanaGestacionNum = parseFloat(semana_gestacion);
    if (isNaN(semanaGestacionNum)) {
      return res.status(400).json({
        status: 'error',
        mensaje: 'El parámetro "semana_gestacion", si se proporciona, debe ser un número.',
      });
    }
  }

  // Validación para condicion_embarazo si se proporciona (debe ser 'S' o 'N' o null)
  if (condicion_embarazo !== undefined && condicion_embarazo !== null && !['S', 'N'].includes(condicion_embarazo)) {
      return res.status(400).json({
          status: 'error',
          mensaje: 'El parámetro "condicion_embarazo", si se proporciona, debe ser "S" o "N".',
      });
  }
  if (anamnesisBool.some((valor) => Number.isNaN(valor))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Un síntoma, lactante o mamadera llegó con un valor que no es verdadero ni falso.',
    });
  }
  if (tipoAlimentacion !== null && !TIPOS_ALIMENTACION.includes(tipoAlimentacion)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'tipo_alimentacion debe ser lme, formula, mixta o familiar.',
    });
  }

  try {
    const queryText = `
      SELECT fn_actualizar_estado_paciente(
        $1::INTEGER,      -- p_id_paciente
        $2::VARCHAR,      -- p_descripcion_factor
        $3::VARCHAR,      -- p_descripcion_naf
        $4::VARCHAR,      -- p_etapa_cambio_psicologico
        $5::VARCHAR,      -- p_medicamentos_actuales
        $6::TEXT,         -- p_notas_varias
        $7::CHAR,         -- p_condicion_embarazo
        $8::NUMERIC,      -- p_semana_gestacion
        $9::TEXT, $10::TEXT, $11::TEXT, $12::TEXT,
        $13::BOOLEAN, $14::BOOLEAN, $15::BOOLEAN, $16::BOOLEAN, $17::BOOLEAN,
        $18::BOOLEAN, $19::BOOLEAN, $20::BOOLEAN, $21::BOOLEAN, $22::BOOLEAN,
        $23::TEXT, $24::BOOLEAN, $25::VARCHAR, $26::BOOLEAN, $27::TEXT, $28::TEXT
      ) AS resultado;
    `;

    const queryParams = [
      pacienteIdNum,
      descripcion_factor,
      descripcion_naf,
      etapa_cambio_psicologico,
      medicamentos_actuales,
      notas_varias,
      condicion_embarazo,
      semanaGestacionNum,
      ...anamnesisTexto.slice(0, 4),
      ...anamnesisBool.slice(0, 10),
      anamnesisTexto[4],
      anamnesisBool[10],
      tipoAlimentacion,
      anamnesisBool[11],
      anamnesisTexto[5],
      anamnesisTexto[6],
    ];

    const result = await pool.query(queryText, queryParams);
    const respuestaDb = result.rows[0].resultado;

    if (respuestaDb.status === 'error') {
      return res.status(400).json(respuestaDb);
    }
    return res.status(200).json(respuestaDb);

  } catch (error) {
    console.error('Error al actualizar perfil clínico del paciente:', error);
    const dbErrorMessage = error.message || 'Error desconocido.';
    const dbErrorCode = error.code;

    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al procesar la solicitud.',
      detalle_db: dbErrorMessage,
      codigo_error_db: dbErrorCode
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 20. PATCH: Actualizar condición de embarazo y semanas de gestación
router.patch('/actualizar_condicion_embarazo', async (req, res) => {
  const {
    id_paciente,
    condicion_embarazo,
    semana_gestacion
  } = req.body;

  // Validación básica de ID
  if (!id_paciente || isNaN(parseInt(id_paciente))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Se requiere un id_paciente válido.'
    });
  }

  try {
    const result = await pool.query(
      'SELECT fn_actualizar_condicion_embarazo($1, $2, $3) AS resultado;',
      [
        parseInt(id_paciente),
        condicion_embarazo ?? null,
        semana_gestacion ?? null
      ]
    );

    const respuesta = result.rows[0].resultado;

    if (respuesta.status === 'error') {
      return res.status(400).json(respuesta);
    }

    return res.status(200).json(respuesta);

  } catch (error) {
    console.error('Error al actualizar condición de embarazo:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al actualizar condición de embarazo.'
    });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 21. GET obtener perfil clinico
router.get('/obtener_perfil_clinico/:id', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = parseInt(req.params.id, 10);

  if (isNaN(id_paciente)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El ID del paciente debe ser un número válido.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         f.id_factor_patologico,
         f.descripcion AS factor_patologico_descripcion,
         f.valor_factor AS factor_patologico_valor,
         naf.id_actividad_fisica,
         naf.descripcion AS actividad_fisica_descripcion,
         naf.valor_naf AS actividad_fisica_valor,
         p.etapa_cambio_psicologico,
         p.medicamentos_actuales,
         p.notas_varias,
         p.cirugias, p.vacunas, p.diuresis, p.digestion,
         p.reflujo, p.acidez, p.hinchazon, p.vomitos, p.nauseas, p.cefalea, p.mareos, p.tinnitus, p.calambres, p.ansiedad,
         p.apetito, p.lactante, p.tipo_alimentacion, p.usa_mamadera, p.formula_lactea, p.preferencias
       FROM paciente p
       LEFT JOIN factor_patologico f ON p.id_factor_patologico = f.id_factor_patologico
       LEFT JOIN nivel_actividad_fisica naf ON p.id_actividad_fisica = naf.id_actividad_fisica
       WHERE p.id_paciente = $1`,
      [id_paciente]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró ningún paciente con ID ${id_paciente}`
      });
    }

    return res.status(200).json({
      status: 'ok',
      datos: result.rows[0]
    });

  } catch (error) {
    console.error('Error al obtener información de salud del paciente:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al obtener la información del paciente.'
    });
  }
});

// 22. POST para eliminar Paciente con manejo de errores desde la BD
router.post('/eliminar_paciente', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  // La identidad sale del token; el correo y la contraseña son la confirmación del paciente
  const id_paciente = req.usuario.id_paciente;
  const { correo, contrasena } = req.body;

  // Validación de entrada
  if (!correo || !contrasena) {
    return res.status(400).json({
      status: 'error',
      error: 'Faltan datos requeridos: correo o contraseña.'
    });
  }

  try {
    const cuenta = await pool.query(
      `SELECT correo, contrasena FROM paciente WHERE id_paciente = $1`,
      [id_paciente]
    );

    if (cuenta.rowCount === 0) {
      return res.status(403).json({ status: 'error', error: 'Correo no registrado' });
    }

    // El correo escrito debe ser el de la cuenta que inició sesión
    if (correo.trim().toLowerCase() !== cuenta.rows[0].correo.trim().toLowerCase()) {
      return res.status(403).json({ status: 'error', error: 'Correo no registrado' });
    }

    // Verificar la contraseña con bcrypt
    const coincide = await comparar(contrasena, cuenta.rows[0].contrasena);
    if (!coincide) {
      return res.status(401).json({ status: 'error', error: 'Contraseña incorrecta' });
    }

    // Llamar a la función de PostgreSQL para eliminar paciente
    const resultado = await pool.query(
      `SELECT fn_eliminar_paciente_por_id($1) AS mensaje;`,
      [id_paciente]
    );

    const mensaje = resultado.rows[0].mensaje;
    res.status(200).json({ status: 'ok', mensaje });

  } catch (error) {
    // Otro error inesperado
    console.error('Error al eliminar paciente:', error);
    res.status(500).json({ status: 'error', error: 'Error interno del servidor' });
  }
});

// 23. GET para OBTENER todas las fechas del historial clínico de un paciente
router.get('/obtener_fechas_historial_clinico/:id_paciente', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); 
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  // Manejar solicitud OPTIONS para preflight CORS
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { id_paciente } = req.params;

  // 1. Validación del parámetro id_paciente
  if (!id_paciente || isNaN(parseInt(id_paciente))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" es obligatorio en la URL y debe ser un número.',
    });
  }
  const pacienteIdNum = parseInt(id_paciente);

  try {
    // 2. Verificar si el paciente existe (opcional, pero buena práctica)
    const pacienteCheck = await pool.query('SELECT 1 FROM Paciente WHERE id_paciente = $1', [pacienteIdNum]);
    if (pacienteCheck.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `Paciente con ID ${pacienteIdNum} no encontrado.`,
      });
    }

    // 3. Consultar las fechas distintas del historial clínico para el paciente
    // Ordenar por fecha descendente para tener las más recientes primero
    const queryText = `
      SELECT DISTINCT fecha
      FROM Historial_Clinico
      WHERE id_paciente = $1
      ORDER BY fecha DESC;
    `;
    const result = await pool.query(queryText, [pacienteIdNum]);

    // 4. Formatear la respuesta
    // El resultado será un array de objetos, cada uno con una propiedad "fecha".
    // Queremos un array de strings de fechas.
    const fechas = result.rows.map(row => {
      // Formatear la fecha a YYYY-MM-DD si es necesario (PostgreSQL la devuelve así por defecto para el tipo DATE)
      // Si la fecha ya viene como string YYYY-MM-DD, esto es redundante pero inofensivo.
      if (row.fecha instanceof Date) {
        return row.fecha.toISOString().split('T')[0];
      }
      return row.fecha; // Asumir que ya es un string YYYY-MM-DD
    });

    if (fechas.length === 0) {
      return res.status(200).json({
        status: 'success',
        mensaje: `No se encontraron registros de historial clínico para el paciente ID ${pacienteIdNum}.`,
        data: [], // Devolver un array vacío
      });
    }

    res.status(200).json({
      status: 'success',
      mensaje: `Fechas de historial clínico obtenidas para el paciente ID ${pacienteIdNum}.`,
      data: fechas,
    });

  } catch (error) {
    console.error('Error al obtener fechas del historial clínico:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener las fechas del historial clínico.',
      detalle_db: error.message,
      codigo_error_db: error.code
    });
  }
});

// 24. GET OBTENER un registro específico del historial clínico por paciente y fecha
router.get('/obtener_historial_clinico/:id_paciente/:fecha', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { id_paciente, fecha } = req.params;

  // 1. Validación de los parámetros de ruta
  if (!id_paciente || isNaN(parseInt(id_paciente))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_paciente" es obligatorio en la URL y debe ser un número.',
    });
  }
  const pacienteIdNum = parseInt(id_paciente);

  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "fecha" es obligatorio en la URL y debe tener el formato YYYY-MM-DD.',
    });
  }

  try {
    // 2. Consultar el registro del historial clínico
    const queryText = `
      SELECT
        id_historial_clinico,
        id_paciente,
        notas_varias,
        etapa_cambio_psicologico,
        medicamentos_actuales,
        id_actividad_fisica,
        id_factor_patologico,
        semana_gestacion,
        condicion_embarazo,
        ${COLUMNAS_ANAMNESIS},
        fecha
      FROM Historial_Clinico
      WHERE id_paciente = $1 AND fecha = $2;
    `;
    const result = await pool.query(queryText, [pacienteIdNum, fecha]);

    // 3. Procesar el resultado
    if (result.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `No se encontró un registro de historial clínico para el paciente ID ${pacienteIdNum} en la fecha ${fecha}.`,
      });
    }

    // El resultado es el primer (y único esperado) registro
    const historialClinico = result.rows[0];

    // Convertir campos numéricos de string a número si el driver los devuelve como string (aunque NUMERIC suele ser número)
    if (historialClinico.semana_gestacion !== null && typeof historialClinico.semana_gestacion === 'string') {
        historialClinico.semana_gestacion = parseFloat(historialClinico.semana_gestacion);
    }
    // El campo fecha ya debería estar en formato YYYY-MM-DD si es de tipo DATE en PG
    if (historialClinico.fecha instanceof Date) {
        historialClinico.fecha = historialClinico.fecha.toISOString().split('T')[0];
    }


    res.status(200).json({
      status: 'success',
      mensaje: `Historial clínico obtenido para el paciente ID ${pacienteIdNum} en la fecha ${fecha}.`,
      data: historialClinico,
    });

  } catch (error) {
    console.error('Error al obtener el historial clínico:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener el historial clínico.',
      detalle_db: error.message,
      codigo_error_db: error.code
    });
  }
});

app.use(router);
module.exports = router