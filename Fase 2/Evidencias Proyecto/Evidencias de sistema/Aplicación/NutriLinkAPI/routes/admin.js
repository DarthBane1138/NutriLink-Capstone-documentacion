const express = require('express');
const router = express.Router();
const pool = require('../db/db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { JWT_SECRET, JWT_EXPIRACION_ADMIN } = require('../config.js');
const { verificarToken, verificarRol } = require('../middlewares/auth.js');


/*
ENDPOINTS ADMINISTRADOR
01. POST público para login de administrador
02. GET nutricionistas pendientes, los más antiguos primero (sin el archivo, solo sus datos)
03. GET entrega el último documento subido por un nutricionista
04. POST para aprobar o rechazar una cuenta pendiente
*/

// 01. POST público para login de administrador
router.post('/login', async (req, res) => {
  const { correo, contrasena } = req.body;

  if (!correo || !contrasena) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'Correo y contraseña son obligatorios.'
    });
  }

  try {
    const result = await pool.query(
      `SELECT id_administrador, nombre, contrasena
       FROM administrador
       WHERE correo = $1 AND activo = true;`,
      [correo]
    );

    const admin = result.rows[0];
    const coincide = admin ? await bcrypt.compare(contrasena, admin.contrasena) : false;

    if (!coincide) {
      return res.status(401).json({
        status: 'error',
        mensaje: 'Correo o contraseña incorrectos.'
      });
    }

    const token = jwt.sign(
      { id_administrador: admin.id_administrador, correo, rol: 'admin' },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRACION_ADMIN }
    );

    res.status(200).json({
      status: 'ok',
      mensaje: 'Autenticación exitosa',
      nombre: admin.nombre,
      token,
      rol: 'admin'
    });
  } catch (error) {
    console.error('Error en login de administrador:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error del servidor' });
  }
});

// 02. GET nutricionistas pendientes, los más antiguos primero (sin el archivo, solo sus datos)
router.get('/pendientes', verificarToken, verificarRol('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT n.id_nutricionista, n.primer_nombre, n.apellido_paterno,
              n.rut_nutricionista, n.dv, n.correo,
              d.nombre_archivo, d.tipo_mime, d.fecha_subida
       FROM nutricionista n
       JOIN LATERAL (
         SELECT nombre_archivo, tipo_mime, fecha_subida
         FROM nutricionista_documento
         WHERE id_nutricionista = n.id_nutricionista
         ORDER BY fecha_subida DESC
         LIMIT 1
       ) d ON true
       WHERE n.estado_verificacion = 'pendiente'
       ORDER BY d.fecha_subida ASC;`
    );
    res.status(200).json({ status: 'ok', pendientes: result.rows });
  } catch (error) {
    console.error('Error al listar pendientes:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error del servidor' });
  }
});

// 03. GET entrega el último documento subido por un nutricionista
router.get('/documento/:id', verificarToken, verificarRol('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ status: 'error', mensaje: 'Identificador inválido.' });
  }

  try {
    const result = await pool.query(
      `SELECT nombre_archivo, tipo_mime, archivo
       FROM nutricionista_documento
       WHERE id_nutricionista = $1
       ORDER BY fecha_subida DESC
       LIMIT 1;`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ status: 'error', mensaje: 'Documento no encontrado.' });
    }

    const doc = result.rows[0];
    res.setHeader('Content-Type', doc.tipo_mime);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(doc.nombre_archivo)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(doc.archivo);
  } catch (error) {
    console.error('Error al obtener documento:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error del servidor' });
  }
});

// 04. POST para aprobar o rechazar una cuenta pendiente
router.post('/nutricionista/:id/revision', verificarToken, verificarRol('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const { decision } = req.body;
  const motivo = (req.body.motivo || '').trim().slice(0, 500);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ status: 'error', mensaje: 'Identificador inválido.' });
  }
  if (!['aprobado', 'rechazado'].includes(decision)) {
    return res.status(400).json({ status: 'error', mensaje: 'La decisión debe ser "aprobado" o "rechazado".' });
  }
  if (decision === 'rechazado' && !motivo) {
    return res.status(400).json({ status: 'error', mensaje: 'Debes indicar el motivo del rechazo.' });
  }

  try {
    const result = await pool.query(
      `SELECT fn_revisar_nutricionista($1, $2, $3, $4);`,
      [id, decision, req.usuario.correo, motivo || null]
    );

    if (!result.rows[0].fn_revisar_nutricionista) {
      return res.status(409).json({
        status: 'error',
        mensaje: 'La cuenta no existe o ya no está pendiente de revisión.'
      });
    }

    const participio = decision === 'aprobado' ? 'aprobada' : 'rechazada';
    res.status(200).json({ status: 'ok', mensaje: `Cuenta ${participio} correctamente.` });
  } catch (error) {
    console.error('Error al revisar cuenta:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error del servidor' });
  }
});

module.exports = router;