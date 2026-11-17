const crypto = require('crypto');
const express = require('express');
const config = require('./config');
const logger = require('./logger');
const pool = require('./db');
const { ApiError, asyncHandler, requestId, requireAuth, notFound, errorHandler } = require('./http');
const { call, ServiceUnavailableError } = require('./clients');

const app = express();
app.use(express.json({ limit: '16kb' }));
app.use(requestId);

app.get('/health', asyncHandler(async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', checks: { db: 'ok' } });
  } catch (e) {
    logger.error(`health: sin conexión a la base: ${e.message}`, req.id);
    res.status(503).json({ status: 'fail', checks: { db: 'fail' } });
  }
}));

// ---------------- Utilidades ----------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENCY = 'BOB';

// Código de error → código HTTP, para repetir la respuesta de una orden rechazada.
const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  PAYMENT_REJECTED: 402,
  EVENT_NOT_FOUND: 404,
  SECTOR_NOT_FOUND: 404,
  SOLD_OUT: 409,
  EVENT_NOT_AVAILABLE: 422,
  SERVICE_UNAVAILABLE: 503,
};

const iso = (d) => (d ? new Date(d).toISOString() : null);
// pg devuelve NUMERIC como texto ("600.00") para no perder precisión: se convierte al responder.
const num = (v) => (v === null || v === undefined ? null : Number(v));
// Se calcula en centavos para evitar errores de redondeo (0.1 + 0.2 ≠ 0.3).
const multiply = (unitPrice, qty) => (Math.round(unitPrice * 100) * qty) / 100;

function orderJson(row, tickets = []) {
  return {
    orderId: row.id,
    userId: row.user_id,
    status: row.status,
    eventId: row.event_id,
    eventName: row.event_name,
    eventDate: iso(row.event_date),
    venue: row.venue,
    sectorId: row.sector_id,
    sectorName: row.sector_name,
    quantity: row.quantity,
    unitPrice: num(row.unit_price),
    total: num(row.total),
    currency: row.currency,
    cardLast4: row.card_last4,
    tickets: tickets.map((t) => ({ ticketId: t.ticket_id, code: t.code, downloadUrl: t.download_url })),
    emailSent: row.email_sent,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

async function ticketsByOrder(orderIds) {
  const map = Object.fromEntries(orderIds.map((id) => [id, []]));
  if (orderIds.length) {
    const { rows } = await pool.query(
      'SELECT order_id, ticket_id, code, download_url FROM order_tickets WHERE order_id = ANY($1) ORDER BY code',
      [orderIds],
    );
    for (const t of rows) map[t.order_id].push(t);
  }
  return map;
}

async function loadOrder(id) {
  const { rows: [row] } = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
  return row;
}

async function update(id, fields) {
  const keys = Object.keys(fields);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`);
  const { rows: [row] } = await pool.query(
    `UPDATE orders SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, ...keys.map((k) => fields[k])],
  );
  return row;
}

// Marca la orden como rechazada, guarda el motivo y libera la Idempotency-Key.
async function reject(order, error, message, details) {
  await update(order.id, {
    status: 'rejected', error_code: error, error_details: details ? JSON.stringify(details) : null, idempotency_key: null,
  });
  return new ApiError(ERROR_STATUS[error] || 503, error, message, details);
}

// Devuelve los cupos. Es idempotente en events, así que se puede llamar "por si acaso".
async function releaseSeats(order, rid) {
  try {
    const r = await call('events', 'POST', `/events/${order.event_id}/sectors/${order.sector_id}/release`,
      { orderId: order.id }, { requestId: rid });
    logger.info(`orden ${order.id}: cupos liberados (${r.body?.released ?? '?'})`, rid);
  } catch (e) {
    // Si events sigue caído, la reserva queda tomada. Se registra para revisarla a mano.
    logger.error(`orden ${order.id}: NO se pudieron liberar los cupos: ${e.message}`, rid);
  }
}

async function issueTickets(order, rid) {
  try {
    const r = await call('tickets', 'POST', '/tickets/batch', {
      orderId: order.id,
      userId: order.user_id,
      eventId: order.event_id,
      eventName: order.event_name,
      eventDate: iso(order.event_date),
      venue: order.venue,
      sectorName: order.sector_name,
      quantity: order.quantity,
    }, { requestId: rid });
    if (r.status !== 201) {
      logger.error(`orden ${order.id}: tickets respondió ${r.status} ${r.body?.error || ''}`, rid);
      return [];
    }
    const values = r.body.tickets.map((t) => [t.ticketId, order.id, t.code, t.downloadUrl]);
    for (const v of values) {
      await pool.query(
        'INSERT INTO order_tickets (ticket_id, order_id, code, download_url) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', v,
      );
    }
    logger.info(`orden ${order.id}: ${values.length} entradas emitidas`, rid);
    return (await ticketsByOrder([order.id]))[order.id];
  } catch (e) {
    logger.error(`orden ${order.id}: no se pudieron emitir las entradas: ${e.message}`, rid);
    return [];
  }
}

async function sendConfirmation(order, tickets, rid) {
  try {
    const r = await call('notifications', 'POST', '/notifications/order-confirmation', {
      to: { email: order.user_email, name: order.user_name },
      orderId: order.id,
      eventName: order.event_name,
      eventDate: iso(order.event_date),
      venue: order.venue,
      sectorName: order.sector_name,
      quantity: order.quantity,
      total: num(order.total),
      currency: order.currency,
      ticketCodes: tickets.map((t) => t.code),
    }, { requestId: rid });
    if (r.status === 202) return true;
    logger.error(`orden ${order.id}: notifications respondió ${r.status} ${r.body?.error || ''}`, rid);
  } catch (e) {
    logger.error(`orden ${order.id}: correo no enviado: ${e.message}`, rid);
  }
  return false;
}

// Respuesta para una orden ya terminada (doble clic o reintento con la misma Idempotency-Key).
async function replay(res, row) {
  if (row.status === 'paid') {
    const tickets = (await ticketsByOrder([row.id]))[row.id];
    return res.status(201).json(orderJson(row, tickets));
  }
  const details = row.error_details || (row.error_code === 'PAYMENT_REJECTED' ? { orderId: row.id } : undefined);
  throw new ApiError(ERROR_STATUS[row.error_code] || 503, row.error_code || 'SERVICE_UNAVAILABLE',
    row.error_code === 'SOLD_OUT' ? 'Agotado' : row.error_code === 'PAYMENT_REJECTED' ? 'El pago fue rechazado'
      : 'No se pudo completar la compra', details);
}

// Si llega un doble clic mientras la primera compra sigue en curso, se espera a que termine.
async function waitUntilDone(id, maxMs = 30000) {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    const row = await loadOrder(id);
    if (row.status !== 'pending') return row;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'La compra anterior todavía se está procesando. Revisa "Mis compras" en un momento.');
}

function validatePurchase(b) {
  const fields = {};
  if (typeof b.eventId !== 'string' || !UUID_RE.test(b.eventId)) fields.eventId = 'Debe ser un UUID';
  if (typeof b.sectorId !== 'string' || !UUID_RE.test(b.sectorId)) fields.sectorId = 'Debe ser un UUID';
  if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 6) fields.quantity = 'La cantidad debe estar entre 1 y 6';
  const number = typeof b.card?.number === 'string' ? b.card.number.replace(/[\s-]/g, '') : '';
  if (!/^\d{16}$/.test(number)) fields['card.number'] = 'La tarjeta debe tener 16 dígitos';
  return fields;
}

// ---------------- Rutas públicas: ../../contratos/orders.md ----------------

app.post('/orders', requireAuth('cliente'), asyncHandler(async (req, res) => {
  const rid = req.id;
  const b = req.body || {};
  const fields = validatePurchase(b);
  if (Object.keys(fields).length) {
    throw new ApiError(400, 'VALIDATION_ERROR', fields.quantity || 'Datos de compra inválidos', { fields });
  }
  const key = req.get('Idempotency-Key') || null;
  if (key && key.length > 100) throw new ApiError(400, 'VALIDATION_ERROR', 'Idempotency-Key demasiado larga');

  // 0. Regla crítica 2: el orderId se genera ANTES de llamar a otros servicios.
  const orderId = crypto.randomUUID();
  let created;
  for (let attempt = 0; attempt < 3 && !created; attempt++) {
    ({ rows: [created] } = await pool.query(
      `INSERT INTO orders (id, user_id, user_email, user_name, idempotency_key, status, event_id, sector_id, quantity, currency)
       VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $9)
       ON CONFLICT (user_id, idempotency_key) DO NOTHING RETURNING *`,
      [orderId, req.user.sub, req.user.email, req.user.name, key, b.eventId, b.sectorId, b.quantity, CURRENCY],
    ));
    if (created) break;
    // Ya existe una orden con esta clave: doble clic o reintento. No se crea otra.
    const { rows: [existing] } = await pool.query(
      'SELECT id FROM orders WHERE user_id = $1 AND idempotency_key = $2', [req.user.sub, key],
    );
    // Si no aparece, la otra orden acaba de rechazarse y liberó la clave: se vuelve a intentar el INSERT.
    if (existing) {
      logger.info(`Idempotency-Key repetida: se devuelve la orden ${existing.id}`, rid);
      return replay(res, await waitUntilDone(existing.id));
    }
  }
  if (!created) throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'No se pudo registrar la compra. Intenta de nuevo.');
  let order = created;
  logger.info(`orden ${orderId} creada: evento ${b.eventId}, ${b.quantity} entradas`, rid);

  // 1. Reservar en events. El precio sale de aquí, nunca de la web (regla crítica 5).
  let reservation;
  try {
    const r = await call('events', 'POST', `/events/${b.eventId}/sectors/${b.sectorId}/reserve`,
      { orderId, quantity: b.quantity }, { requestId: rid });
    if (r.status === 200) {
      reservation = r.body;
    } else if ([404, 409, 422].includes(r.status) && r.body?.error) {
      throw await reject(order, r.body.error, r.body.message, r.body.details);
    } else {
      logger.error(`orden ${orderId}: events respondió ${r.status} ${r.body?.error || ''}`, rid);
      await releaseSeats(order, rid);
      throw await reject(order, 'SERVICE_UNAVAILABLE', 'No se pudo reservar. Intenta más tarde.');
    }
  } catch (e) {
    if (!(e instanceof ServiceUnavailableError)) throw e;
    // Puede que la reserva sí se haya hecho y solo se perdió la respuesta: se libera por si acaso.
    await releaseSeats(order, rid);
    throw await reject(order, 'SERVICE_UNAVAILABLE', 'El servicio de eventos no está disponible. Intenta más tarde.');
  }

  const total = multiply(reservation.unitPrice, b.quantity);
  order = await update(orderId, {
    event_name: reservation.eventName,
    event_date: reservation.eventDate,
    venue: reservation.venue,
    sector_name: reservation.sectorName,
    unit_price: reservation.unitPrice,
    total,
  });

  // 2. Cobrar. Si payments no responde, se reintenta UNA vez con el mismo orderId (no cobra doble).
  const charge = { orderId, amount: total, currency: CURRENCY, card: b.card };
  let payment;
  for (let attempt = 1; attempt <= 2 && !payment; attempt++) {
    try {
      payment = await call('payments', 'POST', '/payments', charge, { requestId: rid });
    } catch (e) {
      if (!(e instanceof ServiceUnavailableError)) throw e;
      logger.warn(`orden ${orderId}: payments no respondió (intento ${attempt} de 2)`, rid);
    }
  }
  // Regla crítica 1: desde aquí el número completo y el CVV no se usan ni se guardan.
  charge.card = undefined;
  b.card = undefined;

  if (!payment || payment.status !== 200) {
    if (payment) logger.error(`orden ${orderId}: payments respondió ${payment.status} ${payment.body?.error || ''}`, rid);
    await releaseSeats(order, rid);
    throw await reject(order, 'SERVICE_UNAVAILABLE', 'El servicio de pagos no está disponible. Intenta más tarde.');
  }
  if (payment.body.status !== 'approved') {
    logger.info(`orden ${orderId}: pago rechazado (${payment.body.reason})`, rid);
    await releaseSeats(order, rid);
    await update(orderId, { card_last4: payment.body.cardLast4 });
    throw await reject(order, 'PAYMENT_REJECTED', 'El pago fue rechazado', { orderId });
  }
  order = await update(orderId, { status: 'paid', card_last4: payment.body.cardLast4 });
  logger.info(`orden ${orderId}: pagada (${total} ${CURRENCY})`, rid);

  // 3. Emitir entradas. Si falla, la orden sigue pagada; se reintenta al consultarla.
  const tickets = await issueTickets(order, rid);

  // 4. Correo. Si falla, la compra igual es válida (regla crítica 4).
  if (tickets.length) {
    const sent = await sendConfirmation(order, tickets, rid);
    if (sent) order = await update(orderId, { email_sent: true });
  }

  res.status(201).json(orderJson(order, tickets));
}));

app.get('/orders/me', requireAuth('cliente'), asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC',
    [req.user.sub],
  );
  const tickets = await ticketsByOrder(rows.map((r) => r.id));
  res.json({ items: rows.map((r) => orderJson(r, tickets[r.id])) });
}));

// ⚠️ Debe ir ANTES que /orders/:orderId.
app.get('/orders/events/:eventId/sales', requireAuth('organizador'), asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  if (!UUID_RE.test(eventId)) throw new ApiError(404, 'EVENT_NOT_FOUND', 'El evento no existe');

  // Se pregunta a events de quién es el evento, reenviando el token del organizador.
  let ev;
  try {
    ev = await call('events', 'GET', `/events/${eventId}`, undefined,
      { requestId: req.id, headers: { Authorization: req.get('Authorization') } });
  } catch (e) {
    if (e instanceof ServiceUnavailableError) {
      throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'El servicio de eventos no está disponible. Intenta más tarde.');
    }
    throw e;
  }
  if (ev.status === 404) throw new ApiError(404, 'EVENT_NOT_FOUND', 'El evento no existe');
  if (ev.status !== 200) throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'No se pudo consultar el evento');
  if (ev.body.organizerId !== req.user.sub) throw new ApiError(403, 'FORBIDDEN', 'El evento pertenece a otro organizador');

  const { rows } = await pool.query(
    `SELECT sector_id, SUM(quantity)::int AS sold, SUM(total) AS revenue
     FROM orders WHERE event_id = $1 AND status = 'paid' GROUP BY sector_id`,
    [eventId],
  );
  const bySectorId = Object.fromEntries(rows.map((r) => [r.sector_id, r]));
  const bySector = ev.body.sectors.map((s) => ({
    sectorId: s.sectorId,
    sectorName: s.name,
    ticketsSold: bySectorId[s.sectorId]?.sold || 0,
    revenue: num(bySectorId[s.sectorId]?.revenue) || 0,
  }));
  res.json({
    eventId,
    ticketsSold: bySector.reduce((a, s) => a + s.ticketsSold, 0),
    revenue: Math.round(bySector.reduce((a, s) => a + s.revenue * 100, 0)) / 100,
    currency: CURRENCY,
    bySector,
  });
}));

app.get('/orders/:orderId', requireAuth('cliente'), asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const row = UUID_RE.test(orderId) ? await loadOrder(orderId) : null;
  // La orden de otro usuario responde igual que una inexistente.
  if (!row || row.user_id !== req.user.sub) throw new ApiError(404, 'ORDER_NOT_FOUND', 'La compra no existe');

  let tickets = (await ticketsByOrder([row.id]))[row.id];
  if (row.status === 'paid' && tickets.length === 0) {
    // tickets falló al comprar: se vuelve a pedir (es idempotente en tickets).
    logger.info(`orden ${row.id}: pagada sin entradas, se reintenta la emisión`, req.id);
    tickets = await issueTickets(row, req.id);
  }
  res.json(orderJson(row, tickets));
}));

app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => logger.info(`orders escuchando en el puerto ${config.port}`));
