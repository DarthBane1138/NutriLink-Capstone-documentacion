// routes/pagos.js
const express = require('express');
const router = express.Router();
const pool = require('../db/db')
const { verificarToken } = require('../middlewares/auth.js');
const crypto = require('crypto');

const { PLANES } = require('../utils/planes.js');

/*Endpoints
01. POST para inciar la sesión de pago y registrar la intención de pago en la base de datos
02. POST para recibir notificaciones de pago (webhook) USO INTERNO: ETpay llama a este endpoint para notificar el resultado del pago. No requiere autenticación.
03. GET para obtener el plan vigente del nutricionista
*/

// 01. POST para inciar la sesión de pago y registrar la intención de pago en la base de datos
router.post('/sesion', verificarToken, async (req, res) => {
  const { plan } = req.body;
  const planInfo = PLANES[plan];
  if (!planInfo) return res.status(400).json({ error: 'Plan inválido' });

  try {
    // Registrar la intencion de pago
    const { rows } = await pool.query(
      `INSERT INTO subscripcion (id_nutricionista, plan, monto)
       VALUES ($1, $2, $3) RETURNING id`,
      [req.usuario.id_nutricionista, plan, planInfo.monto]
    );
    const pagoId = rows[0].id;
    const orderId = `NL-${pagoId}`;

    // Crear la session de pago
    const respuesta = await fetch(`${process.env.ETPAY_API_URL}/session/initialize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merchant_code: process.env.ETPAY_MERCHANT_CODE,
        merchant_api_token: process.env.ETPAY_API_TOKEN,
        merchant_order_id: orderId,
        order_amount: planInfo.monto,
      }),
    });

    if (!respuesta.ok) {
      await pool.query(`UPDATE subscripcion SET estado = 'error' WHERE id = $1`, [pagoId]);
      return res.status(502).json({ error: 'No se pudo crear la sesión de pago' });
    }

    const data = await respuesta.json(); // { token, signature_token, terms_url }

    // Guardar los tokens de la session
    await pool.query(
      `UPDATE subscripcion
       SET merchant_order_id = $1, session_token = $2, signature_token = $3,
           fecha_actualizacion = NOW()
       WHERE id = $4`,
      [orderId, data.token, data.signature_token, pagoId]
    );

    // Iniciar pago - Construir funnel
    const payment_url = `${process.env.ETPAY_PMT_URL}/session/${data.token}`;

    // Envio al Frontend la URL de pago y el token de sesion para que el usuario complete el pago
    res.json({ session_token: data.token, payment_url, merchant_order_id: orderId });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno' });
  }
});

// FUNCIÓN: Verifica la firma de la notificación de pago entrante
function verificarJWT(token, secret) {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [header, payload, firma] = partes;

  const esperada = crypto.createHmac('sha256', secret)
    .update(`${header}.${payload}`).digest();
  const recibida = Buffer.from(firma, 'base64url');

  if (esperada.length !== recibida.length ||
      !crypto.timingSafeEqual(esperada, recibida)) return null;

  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

// 02. POST para recibir notificaciones de pago (webhook)
router.post('/webhook', async (req, res) => {
     console.log(
    'WEBHOOK RECIBIDO:', new Date().toISOString(),
    '| content-type:', req.headers['content-type'],
    '| content-length:', req.headers['content-length'],
    '| tipo de body:', typeof req.body
  );

  try {
    // Acepta {"payment": "..."} ya interpretado, como texto JSON, o el JWT suelto
    let jwt = req.body?.payment;
    if (!jwt && typeof req.body === 'string') {
      try { jwt = JSON.parse(req.body).payment; }
      catch { jwt = req.body.trim(); }
    }
    if (!jwt) return res.status(400).json({ error: 'Falta payment' });

    // Leer el session_token para encontrar el pago y recuperar su signature_token
    const sinVerificar = JSON.parse(
      Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8')
    );
    const { rows } = await pool.query(
      `SELECT id, signature_token, monto, merchant_order_id, estado
       FROM subscripcion WHERE session_token = $1`,
      [sinVerificar.session_token]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Sesión desconocida' });
    const fila = rows[0];

    // Validar la firma = contenido veridico y decodificado
    const pago = verificarJWT(jwt, fila.signature_token);
    if (!pago) {
      console.warn('Webhook con firma inválida, pago id:', fila.id);
      return res.status(401).json({ error: 'Firma inválida' });
    }

    // Comprobar que orden y monto coincidan con la creacion de la sesión de pago
    if (pago.merchant_order_id !== fila.merchant_order_id ||
        Number(pago.merchant_amount) !== Number(fila.monto)) {
      console.warn('Webhook con datos que no coinciden, pago id:', fila.id);
      return res.status(400).json({ error: 'Datos no coinciden' });
    }

    // Si ya estaba confirmado (ETpay reintenta), no reprocesar
    if (fila.estado === 'success') return res.sendStatus(200);

    // Guardar el estado tal como lo entrega ETpay
    const estado = pago.payment_status === true
    ? 'success'
    : pago.payment_status === false
        ? 'error'
        : String(pago.payment_status).toLowerCase();
    const motivo = pago.reason && pago.reason !== 'none' ? pago.reason : null;

    await pool.query(
      `UPDATE subscripcion
       SET estado = $1, payment_token = $2, motivo = $3,
           activa_hasta = CASE WHEN $4 THEN NOW() + INTERVAL '1 month' ELSE activa_hasta END,
           fecha_actualizacion = NOW()
       WHERE id = $5`,
      [estado, pago.payment_token, motivo, estado === 'success', fila.id]
    );

    // HTTP 200 recibido, si no ETpay reintenta
    res.sendStatus(200);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

module.exports = router;

// 03. GET para obtener el plan vigente del nutricionista
router.get('/plan-actual', verificarToken, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT plan, activa_hasta FROM subscripcion
       WHERE id_nutricionista = $1 AND estado = 'success' AND activa_hasta > NOW()
       ORDER BY activa_hasta DESC LIMIT 1`,
      [req.usuario.id_nutricionista]
    );
    if (rows.length === 0) {
      return res.json({ plan: 'gratuito', activa_hasta: null });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo consultar el plan' });
  }
});