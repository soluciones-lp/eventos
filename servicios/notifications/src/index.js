const express = require('express');
const config = require('./config');
const logger = require('./logger');
const transporter = require('./mailer');
const templates = require('./templates');
const { ApiError, asyncHandler, requestId, requireInternal, notFound, errorHandler } = require('./http');

const app = express();
app.use(express.json({ limit: '32kb' }));
app.use(requestId);

// Este servicio no tiene base de datos: el chequeo de salud revisa la conexión SMTP con Mailpit.
app.get('/health', asyncHandler(async (req, res) => {
  try {
    await transporter.verify();
    res.json({ status: 'ok', checks: { smtp: 'ok' } });
  } catch (e) {
    logger.error(`health: Mailpit no responde: ${e.message}`, req.id);
    res.status(503).json({ status: 'fail', checks: { smtp: 'fail' } });
  }
}));

// ---- Validación ----
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = /^EY-[A-Z0-9]{8}$/;
const text = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

function checkRecipient(to, fields) {
  if (!to || typeof to !== 'object') {
    fields.to = 'Falta el destinatario';
    return;
  }
  if (typeof to.email !== 'string' || !EMAIL_RE.test(to.email)) fields['to.email'] = 'Correo inválido';
  if (!text(to.name, 100)) fields['to.name'] = 'Falta el nombre';
}

function validateOrderConfirmation(b) {
  const fields = {};
  checkRecipient(b.to, fields);
  if (typeof b.orderId !== 'string' || !UUID_RE.test(b.orderId)) fields.orderId = 'Debe ser un UUID';
  for (const f of ['eventName', 'venue', 'sectorName']) if (!text(b[f])) fields[f] = 'Obligatorio';
  if (typeof b.eventDate !== 'string' || Number.isNaN(Date.parse(b.eventDate))) fields.eventDate = 'Fecha ISO 8601 inválida';
  if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 6) fields.quantity = 'Entre 1 y 6';
  if (typeof b.total !== 'number' || !(b.total >= 0)) fields.total = 'Debe ser un número';
  if (b.currency !== undefined && b.currency !== 'BOB') fields.currency = 'Solo se acepta BOB';
  if (!Array.isArray(b.ticketCodes) || b.ticketCodes.length === 0 || b.ticketCodes.length > 6
      || !b.ticketCodes.every((c) => typeof c === 'string' && CODE_RE.test(c))) {
    fields.ticketCodes = 'Lista de códigos EY-XXXXXXXX';
  }
  return fields;
}

async function send(req, res, { to, mail, ref }) {
  try {
    const info = await transporter.sendMail({
      from: config.mailFrom,
      to: { name: to.name, address: to.email },
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      headers: { 'X-Request-Id': req.id },
    });
    // Regla 3: se registra el envío, pero nunca el contenido del correo.
    logger.info(`correo enviado ${ref} messageId=${info.messageId}`, req.id);
    res.status(202).json({ status: 'sent', messageId: info.messageId });
  } catch (e) {
    logger.error(`correo NO enviado ${ref}: ${e.code || ''} ${e.message}`, req.id);
    throw new ApiError(502, 'SMTP_ERROR', 'No se pudo enviar el correo');
  }
}

// ---- Rutas del contrato: ../../contratos/notifications.md ----

app.post('/notifications/order-confirmation', requireInternal, asyncHandler(async (req, res) => {
  const b = req.body || {};
  const fields = validateOrderConfirmation(b);
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Datos inválidos', { fields });
  await send(req, res, { to: b.to, mail: templates.orderConfirmation(b), ref: `orderId=${b.orderId}` });
}));

// Opcional: en la v1 nadie llama a esta ruta.
app.post('/notifications/welcome', requireInternal, asyncHandler(async (req, res) => {
  const b = req.body || {};
  const fields = {};
  checkRecipient(b.to, fields);
  if (Object.keys(fields).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Datos inválidos', { fields });
  await send(req, res, { to: b.to, mail: templates.welcome(b), ref: 'tipo=bienvenida' });
}));

app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => logger.info(`notifications escuchando en el puerto ${config.port}`));
