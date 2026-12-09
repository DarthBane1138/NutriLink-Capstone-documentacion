const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')
const bodyParser = require('body-parser');
const multer = require('multer');
const sharp = require('sharp');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { verificarToken, verificarRol } = require('../middlewares/auth.js'); // Protección de endpoints
const { JWT_SECRET, JWT_EXPIRACION_NUTRICIONISTA } = require('../config.js');
const { DIETAS_VALIDAS, OTRAS_DIETAS_VALIDAS, SUPLEMENTOS_VALIDOS, COLUMNA_VISIBILIDAD } = require('../utils/constantesEncuesta');
const { calcularPuntaje } = require('../utils/scoringEncuesta');
// Límite de 200 KB
const upload = multer({
  limits: { fileSize: 300 * 1024 }, // 200 KB
});

const uploadDocumento = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const permitidos = ['application/pdf', 'image/jpeg', 'image/png'];
    cb(null, permitidos.includes(file.mimetype));
  }
});

// El tipo que declara el navegador se puede falsificar así que se revisa también los primeros bytes reales del archivo
function esDocumentoValido(buffer, mime) {
  if (!buffer || buffer.length < 4) return false;
  if (mime === 'application/pdf') return buffer.slice(0, 4).toString() === '%PDF';
  if (mime === 'image/png') return buffer.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (mime === 'image/jpeg') return buffer.slice(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  return false;
}

// Envuelve a multer para responder los errores en JSON
function recibirDocumento(req, res, next) {
  uploadDocumento.single('documento')(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ status: 'error', mensaje: 'El archivo supera los 5 MB.' });
    }
    if (err) {
      return res.status(400).json({ status: 'error', mensaje: 'No se pudo procesar el archivo.' });
    }
    next();
  });
}

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para registrar Nutricionista (retorna ID)
02. POST para hacer login (devuelve id_nutricionista)
03. DELETE para eliminar Nutricionista
04. GET para eliminar Nutricionista por ID (uso interno/backend)
05. POST para obtener nutricionista por correo y contraseña
06. GET para obtener nutricionista por id
07. GET para obtener datos de nutricionista más especialidades (id_nutricionista)
08. PATCH para modificar Nutricionista
09. PATCH para modificar contraseña de Nutricionista
10. GET para obtener todos los nutricionistas
11. GET para obtener especialidades de nutricionista (id_nutricionista)
12. GET para obtener pacientes vinculados a un nutricionista
13. GET para obtención de especialidades disponibles
14. POST: Insertar especialidad para un nutricionista por nombre
15. PATCH: Sincronizar especialidades de un nutricionista
16. POST: registrar centro de atención
17. DELETE: eliminar centro de atención por ID
18. PATCH: modificar centro de atención
19. GET: listar centros de atención por nutricionista
20. GET: Obtener foto nutricionista
21. GET: Obtener encuesta de tendencia de consumo x paciente
22. POST: Guardar encuesta de tendencia de consumo x paciente
23. GET: historial de encuestas de un paciente
24. POST: guardar encuesta global subjetiva
25. GET: historial de la encuesta global subjetiva
*/

// 01. POST PUBLICO para registrar Nutricionista (usando función que retorna ID)
router.post('/registrar', recibirDocumento, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const {
    rut_nutricionista,
    dv,
    primer_nombre,
    apellido_paterno,
    correo,
    contrasena,
  } = req.body;

  const archivo = req.file;
  if (!archivo || !esDocumentoValido(archivo.buffer, archivo.mimetype)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Debes subir tu título o certificado en PDF, JPG o PNG.'
    });
  }

  try {
    // hashear contraseña antes de enviarla a la función
    const salt = await bcrypt.genSalt(10);
    const contrasenaHash = await bcrypt.hash(contrasena, salt);
    const nombreArchivo = Buffer.from(archivo.originalname, 'latin1').toString('utf8').slice(0, 255);
    // guardar nutricionista en la base de datos
    const result = await pool.query(
      `SELECT fn_registrar_nutricionista($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
      [
        rut_nutricionista,
        dv,
        primer_nombre,
        apellido_paterno,
        correo,
        contrasenaHash, //hash de la contraseña
        nombreArchivo,
        archivo.mimetype,
        archivo.buffer
      ]
    );
    // enviar respuesta JSON
    res.status(201).json({
      status: 'ok',
      mensaje: 'Registro recibido. Revisaremos tu documento y te avisaremos cuando tu cuenta esté aprobada.',
      rol: 'nutricionista',
      estado: 'pendiente'
    });
  } catch (error) {
    console.error('Error en base de datos:', error);
        // Restricción unique cod
        if (error.code === '23505') {
            const detalle = error.detail || '';
            if (detalle.includes('correo') || error.constraint?.includes('correo')) {
                return res.status(409).json({
                    status: 'error',
                    mensaje: 'El correo electrónico ya se encuentra registrado.'
                });
            }
            if (detalle.includes('rut') || error.constraint?.includes('rut')) {
                return res.status(409).json({
                    status: 'error',
                    mensaje: 'El RUT ingresado ya se encuentra registrado.'
                });
            }
            return res.status(409).json({
                status: 'error',
                mensaje: 'El usuario ya existe en el sistema.'
            });
        }
        return res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al procesar el registro.'
        });
    }
});

// 02. POST PUBLICO para hacer login (devuelve id_nutricionista)
router.post('/login', async (req, res) => {
  const { correo, contrasena } = req.body;

  // Validación previa
  if (!correo || !contrasena) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Correo y contraseña son obligatorios.'
    });
  }

  try {
    // consultar usuario por correo
    const result = await pool.query(
      `SELECT id_nutricionista, contrasena, estado_verificacion FROM nutricionista WHERE correo = $1;`,
      [correo]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ status: 'error', mensaje: 'Correo no registrado' });
    }

    const usuario = result.rows[0];

    // comparar contraseñas
    const isMatch = await bcrypt.compare(contrasena, usuario.contrasena);
    if (!isMatch) {
      return res.status(401).json({ status: 'error', mensaje: 'Contraseña incorrecta' });
    }

    // cuenta aún no aprobada: no se entrega token
    if (usuario.estado_verificacion === 'pendiente') {
      return res.status(403).json({
        status: 'error',
        estado: 'pendiente',
        mensaje: 'Tu cuenta aún está en revisión. Te avisaremos cuando sea aprobada.'
      });
    }

    if (usuario.estado_verificacion === 'rechazado') {
      const doc = await pool.query(
        `SELECT motivo_rechazo FROM nutricionista_documento
         WHERE id_nutricionista = $1
         ORDER BY fecha_subida DESC LIMIT 1;`,
        [usuario.id_nutricionista]
      );
      return res.status(403).json({
        status: 'error',
        estado: 'rechazado',
        mensaje: 'No pudimos validar tu documento.',
        motivo: doc.rows[0]?.motivo_rechazo || null
      });
    }
    
    // generar token JWT
    const token = jwt.sign({ id_nutricionista: usuario.id_nutricionista, correo, rol: 'nutricionista' }, JWT_SECRET, { expiresIn: JWT_EXPIRACION_NUTRICIONISTA });

    res.status(200).json({
      status: 'ok',
      mensaje: 'Autenticación exitosa',
      id_nutricionista: usuario.id_nutricionista,
      token,
      rol: 'nutricionista'
    });

  } catch (error) {
    const msg = error.message;

    const errores_conocidos = ['Correo no registrado', 'Contraseña incorrecta'];

    if (errores_conocidos.includes(msg)) {
      return res.status(401).json({ status: 'error', mensaje: msg });
    }

    console.error('Error en autenticación:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error del servidor',
      detalle: error.message
    });
  }
});

// 03. DELETE para eliminar Nutricionista con manejo de errores desde la BD
router.delete('/eliminar', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { contrasena } = req.body;
  const correo = req.usuario.correo;
  const id_nutricionista = req.usuario.id_nutricionista;

  // Validación de entrada
  if (!contrasena) {
    return res.status(400).json({
      status: 'error',
      error: 'La contraseña es requerida'
    });
  }

  try {
    // Buscar el hash guardado
    const result = await pool.query(
      `SELECT contrasena FROM nutricionista WHERE correo = $1;`,
      [correo]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ status: 'error', mensaje: 'Correo no registrado' });
    }

    // Comparar con bcrypt
    const isMatch = await bcrypt.compare(contrasena, result.rows[0].contrasena);
    if (!isMatch) {
      return res.status(401).json({ status: 'error', mensaje: 'Contraseña bcrypt incorrecta' });
    }

    console.log('req.usuario completo:', req.usuario);
    console.log('id_nutricionista a usar:', id_nutricionista);

    // ejecutar la eliminación en cascada
    const resultado = await pool.query(
      `SELECT fn_eliminar_nutricionista($1) AS mensaje;`,
      [id_nutricionista]
    );

    res.status(200).json({ status: 'ok', mensaje: resultado.rows[0].mensaje })

  } catch (error) {
    console.error('Error al eliminar nutricionista:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error interno del servidor' });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 04. GET para eliminar Nutricionista por ID (uso interno/backend, tiene que ser GET para usarlo directamente como URL en el navegador)
router.get('/eliminar_por_id/:id_nutricionista', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_nutricionista } = req.params;

  // Validación básica
  if (!id_nutricionista) {
    return res.status(400).json({
      error: 'Falta el parámetro requerido: id_nutricionista en la URL.'
    });
  }

  try {
    const resultado = await pool.query(
      `SELECT fn_eliminar_nutricionista_id($1) AS mensaje;`,
      [parseInt(id_nutricionista)]
    );

    const mensaje = resultado.rows[0].mensaje;
    res.status(200).json({ mensaje });

  } catch (error) {
    console.error('Error al eliminar nutricionista por ID:', error);
    res.status(400).json({ error: error.message });
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 05. POST para obtener nutricionista por correo y contraseña
router.post('/obtener_nutricionista', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  
  const { correo, contrasena } = req.body;
  
  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_nutricionista($1, $2)
      `, [correo, contrasena]);
      
      res.json(result.rows);
    } catch (err) {
      console.error('Error al autenticar nutricionista:', err.message);
      res.status(400).json({ error: err.message });
    }
  });
  
// 06. GET para obtener nutricionista por id
router.get('/obtener_nutricionista_id/:id_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_nutricionista } = req.params;
  if (parseInt(id_nutricionista) !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_nutricionista_id($1)
    `, [parseInt(id_nutricionista)]);

    res.json(result.rows);
  } catch (err) {
    console.error('Error al obtener nutricionista:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 07. GET para obtener datos de nutricionista más especialidades (id_nutricionista)
router.get('/obtener_nutricionista_mas_especialidades/:id_nutricionista', verificarToken, async (req, res) => {
  const { id_nutricionista } = req.params;
  if (parseInt(id_nutricionista) !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_nutricionista_mas_especialidades($1)
    `, [parseInt(id_nutricionista)]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        mensaje: 'Nutricionista no encontrado'
      });
    }

    const nutricionista = result.rows[0];

    // Procesar la imagen si existe
    if (nutricionista.foto) {
      const base64 = nutricionista.foto.toString('base64');
      nutricionista.foto_base64 = `data:image/jpeg;base64,${base64}`;
      delete nutricionista.foto;
    }

    res.status(200).json(nutricionista);
  } catch (err) {
    console.error('Error en la función:', err.message);

    if (err.message.includes('ID de nutricionista no registrado')) {
      return res.status(404).json({
        mensaje: 'Nutricionista no encontrado'
      });
    }

    res.status(500).json({
      status: 'error',
      mensaje: 'Error del servidor'
    });
  }
});

// 08. PATCH para modificar Nutricionista
router.patch('/modificar', verificarToken, upload.single('foto'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const correo = req.usuario.correo;
  // se quita correo para evitar interceptar la petición
  const {
    primer_nombre,
    segundo_nombre,
    apellido_paterno,
    apellido_materno,
    fecha_nacimiento,
    telefono
  } = req.body;

  const file = req.file;

  let fotoBytea = null;

  try {
    // Log para depuración
    console.log("Correo recibido:", correo);
    console.log("Archivo recibido:", file ? file.originalname : 'No se envió archivo');
    console.log("Tipo de archivo:", file ? file.mimetype : 'N/A');
    console.log("Tamaño archivo:", file ? file.size : 'N/A');

    // Validar y procesar imagen si se incluye
    if (file) {
      if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.mimetype)) {
        return res.status(400).json({
          error: 'Formato de imagen no permitido. Solo JPG o PNG.'
        });
      }

      if (file.size > 300 * 1024) { // límite 300 KB
        return res.status(400).json({ error: 'La imagen no debe superar los 300 KB.' });
      }

      try {
        fotoBytea = await sharp(file.buffer)
          .resize(256, 256, { fit: 'cover' })
          .jpeg({ quality: 80 })
          .toBuffer();
      } catch (err) {
        console.error('Error al procesar imagen con sharp:', err);
        return res.status(500).json({ error: 'Error al procesar la imagen.' });
      }
    }

    console.log("Ejecutando función con:", {
      correo,
      primer_nombre,
      segundo_nombre,
      apellido_paterno,
      apellido_materno,
      fecha_nacimiento,
      telefono,
      fotoByteaSize: fotoBytea ? fotoBytea.length : 0
    });

    await pool.query(
      `SELECT fn_modificar_nutricionista(
        $1, $2, $3, $4, $5, $6, $7, $8
      );`,
      [
        correo,
        primer_nombre || null,
        segundo_nombre || null,
        apellido_paterno || null,
        apellido_materno || null,
        fecha_nacimiento || null,
        fotoBytea,
        telefono || null
      ]
    );

    res.status(200).json({ mensaje: 'Datos del nutricionista modificados correctamente' });

  } catch (error) {
    console.error('Error al modificar nutricionista:', error);
    res.status(500).json({
      error: error.message || 'Error al modificar nutricionista'
    });
  }
});

// 09. PATCH para modificar contraseña de Nutricionista
router.patch('/modificar_contrasena', verificarToken, async (req, res) => {
  const correo = req.usuario.correo;
  const { contrasena_actual, contrasena_nueva } = req.body;

  if (!correo || !contrasena_actual || !contrasena_nueva) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Faltan campos requeridos para modificar la contraseña.'
    });
  }

  try {
    // Consultar el hash actual de la base de datos
    const userResult = await pool.query(
      'SELECT contrasena FROM nutricionista WHERE correo = $1;',
      [correo]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Correo no registrado.'
      });
    }
    const hashActual = userResult.rows[0].contrasena;

    // Comparar la contraseña actual proporcionada con el hash almacenado
    const coincide = await bcrypt.compare(contrasena_actual, hashActual);
    if (!coincide) {
      return res.status(400).json({
        status: 'error',
        mensaje: 'Contraseña actual incorrecta.'
      });
    }

    // Hash de la nueva contraseña
    const salt = await bcrypt.genSalt(10);
    const nuevaHash = await bcrypt.hash(contrasena_nueva, salt);

    const result = await pool.query(
      `SELECT fn_modificar_contrasena($1, $2) AS mensaje;`,
      [correo, nuevaHash]
    );

    let mensaje = result.rows[0].mensaje;

    if (mensaje.startsWith('ERROR:')) {
      return res.status(400).json({
        status: 'error',
        mensaje: mensaje.replace('ERROR: ', '')
      });
    }
    return res.status(200).json({
      status: 'ok',
      mensaje
    });

  } catch (error) {
    console.error('Error inesperado al modificar la contraseña:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor.'
    });
  }
});

// 10. GET para obtener todos los nutricionistas
// El paciente necesita ver a cualquier nutricionista para elegir con quién atenderse
router.get('/obtener_todos', verificarToken, verificarRol('paciente', 'nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_nutricionistas()
    `);

    res.status(200).json(result.rows);
  } catch (err) {
    console.error('Error al obtener todos los nutricionistas:', err.message);
    res.status(500).json({ error: 'Error al obtener nutricionistas' });
  }
});

// 11. GET para obtener especialidades de nutricionista (id_nutricionista)
router.get('/obtener_nutricionista_especialidades/:id_nutricionista', verificarToken, verificarRol('paciente', 'nutricionista'), async (req, res) => {
  const { id_nutricionista } = req.params;

  try {
    // 1. Verificar si existe el nutricionista
    const nutricionistaResult = await pool.query(`
      SELECT 1 FROM nutricionista WHERE id_nutricionista = $1
    `, [parseInt(id_nutricionista)]);

    if (nutricionistaResult.rowCount === 0) {
      return res.status(404).json({
        mensaje: 'Nutricionista no encontrado'
      });
    }

    // 2. Obtener especialidades
    const especialidadesResult = await pool.query(`
      SELECT * FROM fn_obtener_especialidades_nutricionista($1)
    `, [parseInt(id_nutricionista)]);

    if (especialidadesResult.rowCount === 0) {
      return res.status(200).json({
        mensaje: 'Este nutricionista no tiene especialidades registradas'
      });
    }

    // 3. Si tiene especialidades, las devolvemos
    res.status(200).json(especialidadesResult.rows);

  } catch (err) {
    console.error('Error en la función:', err.message);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error del servidor'
    });
  }
});

// 12. GET para obtener pacientes vinculados a un nutricionista
router.get('/obtener_pacientes_nutricionista/:id_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_nutricionista } = req.params;
  if (parseInt(id_nutricionista) !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    const result = await pool.query(`
      SELECT * FROM fn_obtener_pacientes_por_nutricionista($1)
    `, [parseInt(id_nutricionista)]);

    res.status(200).json({
      status: 'ok',
      mensaje: result.rows.length === 0 
        ? 'El nutricionista aún no tiene pacientes vinculados' 
        : 'Pacientes obtenidos correctamente',
      data: result.rows
    });

  } catch (err) {
    const msg = err.message;

    if (msg.includes('nutricionista no registrado')) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Nutricionista no registrado'
      });
    }

    console.error('Error al obtener pacientes del nutricionista:', msg);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error del servidor'
    });
  }
});

// 13. GET PUBLICO para obtención de especialidades disponibles
router.get('/especialidades', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  try {
    const result = await pool.query(`
      SELECT * FROM especialidad
    `);

    if (result.rows.length === 0) {
      return res.status(404).json([]);
    }

    res.status(200).json(result.rows);

  } catch (err) {
    console.error('Error al obtener especialidades disponibles:', err.message);
    res.status(500).json([]);
  }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 14. POST: Insertar especialidad para un nutricionista por nombre
router.post('/insertar_especialidad', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { nombre_especialidad, id_nutricionista } = req.body;

  // Validación básica
  if (!nombre_especialidad || !id_nutricionista) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Faltan parámetros requeridos: "nombre_especialidad" o "id_nutricionista".'
    });
  }

  try {
    const result = await pool.query(
      'SELECT insertar_especialidad_nutricionista($1, $2) AS mensaje',
      [nombre_especialidad, id_nutricionista]
    );

    const mensaje = result.rows[0].mensaje;

    if (mensaje === 'Especialidad insertada correctamente.') {
      res.json({ status: 'ok', mensaje });
    } else {
      res.status(404).json({ status: 'error', mensaje });
    }
  } catch (err) {
    console.error('Error al insertar especialidad para nutricionista:', err);
    res.status(500).json({ status: 'error', mensaje: 'Error interno del servidor.' });
  }
});

// 15. PATCH: Sincronizar especialidades de un nutricionista
router.patch('/sincronizar_especialidades', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_nutricionista = req.usuario.id_nutricionista;
  const { especialidades } = req.body;

  if (!Array.isArray(especialidades)) {
    return res.status(400).json({
      status: 'error',
      mensaje: '"especialidades" debe ser un arreglo válido de strings.'
    });
  }

  try {
    const result = await pool.query(
      'SELECT fn_sincronizar_especialidades($1, $2) AS resultado;',
      [id_nutricionista, especialidades]
    );

    const respuesta = result.rows[0].resultado;

    if (respuesta.status === 'error') {
      return res.status(400).json(respuesta);
    }

    return res.status(200).json(respuesta);

  } catch (error) {
    console.error('Error al sincronizar especialidades:', error.message);

    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno al sincronizar especialidades.',
      detalle: error.message  // útil para desarrollo, puedes quitarlo en producción
    });
  }
});

// 16. POST: registrar centro de atención
router.post('/registrar_centro_atencion', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_nutricionista = req.usuario.id_nutricionista;

  const {
    nombre_centro,
    direccion,
  } = req.body;

  try {
    const resultado = await pool.query(
      `SELECT fn_agregar_centro_atencion($1, $2, $3) AS id_centro`,
      [nombre_centro, direccion, id_nutricionista]
    );

    const idCentroGenerado = resultado.rows[0].id_centro;

    res.status(201).json({
      status: 'ok',
      mensaje: 'Centro de atención registrado correctamente',
      id_centro: idCentroGenerado
    });

  } catch (error) {
    console.error('Error al registrar centro de atención:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error al registrar centro de atención',
      detalle: error.message
    });
  }
});

// 17. DELETE: eliminar centro de atención por ID
router.delete('/eliminar_centro_atencion/:id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const idCentro = parseInt(req.params.id, 10);

  if (isNaN(idCentro)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'ID de centro inválido'
    });
  }
  try {
    // verificar de quien es el centro
    const propietario = await pool.query(
      `SELECT id_nutricionista FROM centro_atencion WHERE id_centro = $1`,
      [idCentro]
    );

    if (propietario.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Centro de atención no encontrado.'
      });
    }

    // comparar
    if (propietario.rows[0].id_nutricionista !== req.usuario.id_nutricionista) {
      return res.status(403).json({
        status: 'error',
        mensaje: 'No tienes permiso para eliminar este centro de atención.'
      });
    }

    // eliminar
    const resultado = await pool.query(
      `SELECT fn_eliminar_centro_atencion($1) AS mensaje`,
      [idCentro]
    );

    const mensaje = resultado.rows[0].mensaje;

    res.status(200).json({
      status: 'ok',
      mensaje
    });

  } catch (error) {
    console.error('Error al eliminar centro de atención:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error al eliminar centro de atención',
      detalle: error.message
    });
  }
});

// 18. PATCH: modificar centro de atención
router.patch('/modificar_centro_atencion', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const {
    id_centro,
    nombre_centro = null,
    direccion = null
  } = req.body;

  // Validación básica
  if (!id_centro || isNaN(parseInt(id_centro, 10))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'ID de centro inválido o no proporcionado'
    });
  }

  try {
    // validar pertenencia
    const propietario = await pool.query(
      `SELECT id_nutricionista FROM centro_atencion WHERE id_centro = $1`,
      [id_centro]
    );

    if (propietario.rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: 'Centro de atención no encontrado.'
      });
    }
    // comparar
    if (propietario.rows[0].id_nutricionista !== req.usuario.id_nutricionista) {
      return res.status(403).json({
        status: 'error',
        mensaje: 'No tienes permiso para modificar este centro de atención.'
      });
    }
    // modificar
    const resultado = await pool.query(
      `SELECT fn_modificar_centro_atencion($1, $2, $3) AS mensaje`,
      [id_centro, nombre_centro, direccion]
    );

    const mensaje = resultado.rows[0].mensaje;

    res.status(200).json({
      status: 'ok',
      mensaje
    });

  } catch (error) {
    console.error('Error al modificar centro de atención:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error al modificar centro de atención',
      detalle: error.message
    });
  }
});

// 19. GET: listar centros de atención por nutricionista
router.get('/centros_atencion/:id_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const idNutricionista = parseInt(req.params.id_nutricionista, 10);

  if (isNaN(idNutricionista)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'ID de nutricionista inválido'
    });
  }

  // comparar autorización
  if (idNutricionista !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    const resultado = await pool.query(
      `SELECT id_centro, nombre_centro, direccion FROM centro_atencion WHERE id_nutricionista = $1`,
      [idNutricionista]
    );

    res.status(200).json({
      status: 'ok',
      centros: resultado.rows
    });

  } catch (error) {
    console.error('Error al consultar centros de atención:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error al consultar centros de atención',
      detalle: error.message
    });
  }
});

// 20. GET: Obtener foto nutricionista
router.get('/foto_nutricionista/:id', verificarToken, verificarRol('paciente', 'nutricionista'), async (req, res) => {
  const id_nutricionista = parseInt(req.params.id, 10);

  try {
    const result = await pool.query(
      'SELECT foto FROM nutricionista WHERE id_nutricionista = $1',
      [id_nutricionista]
    );

    if (result.rows.length === 0 || !result.rows[0].foto) {
      return res.status(404).send('Imagen no encontrada');
    }

    const foto = result.rows[0].foto;

    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Content-Length', foto.length);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    res.send(foto);
  } catch (error) {
    console.error('Error al obtener imagen:', error);
    res.status(500).send('Error interno');
  }
});

// 21. GET: Obtener encuesta de tendencia de consumo x paciente
router.get('/encuesta/alimentos', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
 
  const { dieta } = req.query;
 
  if (!DIETAS_VALIDAS.includes(dieta)) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'La dieta debe ser omnivoro, vegetariano o vegano.'
    });
  }
 
  try {
    const columna = COLUMNA_VISIBILIDAD[dieta];
 
    const alimentos = await pool.query(
      `SELECT id_alimento, codigo, nombre, grupo, porcion_referencia
         FROM alimento_encuesta
        WHERE ${columna} = TRUE
        ORDER BY orden;`
    );
    const frecuencias = await pool.query(
      `SELECT indice, etiqueta FROM frecuencia_consumo ORDER BY indice;`
    );
 
    res.status(200).json({
      status: 'ok',
      alimentos: alimentos.rows,
      frecuencias: frecuencias.rows,
    });
  } catch (error) {
    console.error('Error al obtener alimentos de la encuesta:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener la encuesta.'
    });
  }
});

// 22. POST: Guardar encuesta de tendencia de consumo x paciente
router.post('/encuesta/guardar', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
 
  const {
    id_paciente,
    dieta,
    otra_dieta = [],
    multivitaminico_frecuencia = 0,
    suplemento = [],
    respuesta,
  } = req.body;

  if (!Array.isArray(otra_dieta) || !otra_dieta.every(d => OTRAS_DIETAS_VALIDAS.includes(d))) {
  return res.status(400).json({ status: 'error', mensaje: 'La otra dieta no es válida.' });
  }
  if (!Array.isArray(suplemento) || !suplemento.every(s => SUPLEMENTOS_VALIDOS.includes(s))) {
    return res.status(400).json({ status: 'error', mensaje: 'El suplemento no es válido.' });
  }
 
  const toma_b12 = suplemento.includes('b12');
 
  try {
    const result = await pool.query(
      `SELECT fn_guardar_encuesta($1, $2, $3::text[], $4, $5::text[], $6, $7::jsonb);`,
      [
        id_paciente,
        dieta,
        otra_dieta,
        multivitaminico_frecuencia,
        suplemento,
        toma_b12,
        JSON.stringify(respuesta),
      ]
    );
    const id_sesion = result.rows[0].fn_guardar_encuesta;
 
    // Calcular el puntaje ICA
    // Trae cada respuesta ya convertida a "veces por día" (join con frecuencia_consumo), para no repetir esa conversión en JS.
    const respuestasConvertidas = await pool.query(
      `SELECT ae.codigo, fc.veces_por_dia
         FROM respuesta_encuesta re
         JOIN alimento_encuesta ae ON ae.id_alimento = re.id_alimento
         JOIN frecuencia_consumo fc ON fc.indice = re.frecuencia
        WHERE re.id_sesion = $1;`,
      [id_sesion]
    );
    const valores = {};
    respuestasConvertidas.rows.forEach(r => { valores[r.codigo] = Number(r.veces_por_dia); });
 
    const { puntaje, categoria, alertas } = calcularPuntaje({ dieta, toma_b12, suplemento, valores });
 
    await pool.query(
      `UPDATE sesion_encuesta SET puntaje_total = $1, categoria = $2 WHERE id_sesion = $3;`,
      [puntaje, categoria, id_sesion]
    );
 
    res.status(201).json({
      status: 'ok',
      mensaje: 'Encuesta guardada correctamente',
      id_sesion,
      puntaje,
      categoria,
      alertas
    });
  } catch (error) {
    console.error('Error al guardar la encuesta:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al guardar la encuesta.'
    });
  }
});

// 23. GET: historial de encuestas de un paciente
router.get('/encuesta/historial/:id_paciente', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
 
  const id_paciente = Number(req.params.id_paciente);
  if (!Number.isInteger(id_paciente)) {
    return res.status(400).json({ status: 'error', mensaje: 'El paciente no es válido.' });
  }
 
  try {
    const sesiones = await pool.query(
      `SELECT id_sesion, fecha, dieta, otra_dieta, suplemento, puntaje_total, categoria
         FROM sesion_encuesta
        WHERE id_paciente = $1
        ORDER BY fecha DESC;`,
      [id_paciente]
    );
    res.status(200).json({ status: 'ok', sesiones: sesiones.rows });
  } catch (error) {
    console.error('Error al obtener el historial de encuestas:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener el historial.'
    });
  }
});

// 24. POST: guardar encuesta global subjetiva
router.post('/encuesta_egs/guardar', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const { id_paciente, tipo, respuestas } = req.body;
  const pacienteId = Number(id_paciente);
  if (!Number.isInteger(pacienteId) || !tipo || !respuestas || typeof respuestas !== 'object') {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Faltan el paciente, el tipo o las respuestas.'
    });
  }

  try {
    const guardado = await pool.query(
      `SELECT fn_guardar_encuesta_egs($1, $2, $3::jsonb) AS id_encuesta;`,
      [pacienteId, tipo, JSON.stringify(respuestas)]
    );
    const idEncuesta = guardado.rows[0].id_encuesta;
    const fila = await pool.query(
      `SELECT id_encuesta, id_paciente, fecha, tipo, respuestas, puntaje, resultado
         FROM encuesta_global_subjetiva
        WHERE id_encuesta = $1;`,
      [idEncuesta]
    );
    res.status(201).json({
      status: 'ok',
      mensaje: 'Encuesta guardada correctamente',
      encuesta: fila.rows[0]
    });
  } catch (error) {
    console.error('Error al guardar la encuesta global subjetiva:', error);
    if (error.code === 'P0001') {
      return res.status(400).json({ status: 'error', mensaje: error.message });
    }
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al guardar la encuesta.'
    });
  }
});

// 25. GET: historial de la encuesta global subjetiva
router.get('/encuesta_egs/historial/:id_paciente', verificarToken, verificarRol('nutricionista'), async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  const id_paciente = Number(req.params.id_paciente);
  if (!Number.isInteger(id_paciente)) {
    return res.status(400).json({ status: 'error', mensaje: 'El paciente no es válido.' });
  }

  try {
    const encuestas = await pool.query(
      `SELECT id_encuesta, fecha, tipo, respuestas, puntaje, resultado
         FROM encuesta_global_subjetiva
        WHERE id_paciente = $1
        ORDER BY fecha DESC, id_encuesta DESC;`,
      [id_paciente]
    );
    res.status(200).json({ status: 'ok', encuestas: encuestas.rows });
  } catch (error) {
    console.error('Error al obtener el historial de la encuesta global subjetiva:', error);
    return res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener el historial.'
    });
  }
});

app.use(router);
module.exports = router