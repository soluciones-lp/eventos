// Contenido de los correos. Mismo formato que la web: "Bs 600,00" y fechas en hora de Bolivia.
const config = require('./config');

const money = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatMoney = (amount) => `Bs ${money.format(Number(amount) || 0)}`;
const formatDate = (iso) =>
  new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'full', timeStyle: 'short', hourCycle: 'h23' });

// Todo dato que viene en la petición se escapa antes de ir al HTML (un nombre de evento
// con "<script>" no debe convertirse en código dentro del correo).
const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Un asunto con saltos de línea podría inyectar cabeceras de correo.
const oneLine = (value) => String(value).replace(/[\r\n]+/g, ' ').trim();

function layout(title, bodyHtml) {
  return `<!doctype html>
<html lang="es"><body style="margin:0;background:#f6f7fb;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#1c2030">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e2e5ee;border-radius:12px">
      <tr><td style="padding:20px 24px;border-bottom:1px solid #e2e5ee;font-size:20px;font-weight:800">Entradas<span style="color:#5b3df5">Ya</span></td></tr>
      <tr><td style="padding:24px">
        <h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
        ${bodyHtml}
      </td></tr>
    </table>
    <p style="color:#646b80;font-size:12px;margin:16px 0 0">Este es un correo automático, no respondas a este mensaje.</p>
  </td></tr></table>
</body></html>`;
}

function button(href, label) {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="background:#5b3df5;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600;display:inline-block">${esc(label)}</a></p>`;
}

function orderConfirmation(d) {
  const link = `${config.webUrl}/mis-entradas`;
  const subject = oneLine(`Tus entradas para ${d.eventName}`);
  const rows = [
    ['Evento', d.eventName],
    ['Fecha', `${formatDate(d.eventDate)} (hora de Bolivia)`],
    ['Lugar', d.venue],
    ['Sector', d.sectorName],
    ['Cantidad', String(d.quantity)],
    ['Total', formatMoney(d.total)],
  ];

  const html = layout(`¡Gracias por tu compra, ${d.to.name}!`, `
    <p style="margin:0 0 16px">Tu pago fue aprobado. Estos son los datos de tu compra:</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">
      ${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#646b80;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;font-weight:600">${esc(v)}</td></tr>`).join('')}
    </table>
    <p style="margin:20px 0 8px">Códigos de tus entradas:</p>
    <p style="margin:0">${d.ticketCodes.map((c) => `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 10px;background:#f6f7fb;border-radius:8px;font-family:Consolas,monospace;font-weight:700;letter-spacing:1px">${esc(c)}</span>`).join('')}</p>
    ${button(link, 'Descargar mis entradas')}
    <p style="color:#646b80;font-size:13px;margin:0">Presenta el código QR de cada entrada en la puerta. Cada entrada sirve para un solo ingreso.<br>Orden: ${esc(d.orderId)}</p>
  `);

  const text = [
    `¡Gracias por tu compra, ${d.to.name}!`,
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    `Códigos de tus entradas: ${d.ticketCodes.join(', ')}`,
    '',
    `Descarga tus entradas en: ${link}`,
    `Orden: ${d.orderId}`,
  ].join('\n');

  return { subject, html, text };
}

function welcome(d) {
  const link = `${config.webUrl}/`;
  const subject = 'Bienvenido a EntradasYa';
  const html = layout(`¡Hola, ${d.to.name}!`, `
    <p style="margin:0">Tu cuenta en EntradasYa está lista. Ya puedes comprar entradas para los próximos eventos.</p>
    ${button(link, 'Ver la cartelera')}
  `);
  const text = `¡Hola, ${d.to.name}!\n\nTu cuenta en EntradasYa está lista.\nCartelera: ${link}`;
  return { subject, html, text };
}

module.exports = { orderConfirmation, welcome };
