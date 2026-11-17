// Funciones por servicio. Cada una corresponde a una ruta pública de los contratos (../../contratos/).
import { request } from './client.js';

// ---- auth (contratos/auth.md) ----
export const authApi = {
  register: (data) => request('POST', '/auth/register', { body: data }),
  login: (email, password) => request('POST', '/auth/login', { body: { email, password } }),
  me: () => request('GET', '/auth/me'),
};

// ---- events (contratos/events.md) ----
export const eventsApi = {
  list: () => request('GET', '/events'),
  get: (eventId) => request('GET', `/events/${eventId}`),
  mine: () => request('GET', '/events/mine'),
  create: (data) => request('POST', '/events', { body: data }),
  update: (eventId, data) => request('PATCH', `/events/${eventId}`, { body: data }),
  publish: (eventId) => request('POST', `/events/${eventId}/publish`),
  cancel: (eventId) => request('POST', `/events/${eventId}/cancel`),
};

// ---- orders (contratos/orders.md) ----
export const ordersApi = {
  /** idempotencyKey: el mismo valor en los reintentos del MISMO intento de compra (evita doble cobro por doble clic) */
  create: (data, idempotencyKey) =>
    request('POST', '/orders', { body: data, headers: { 'Idempotency-Key': idempotencyKey } }),
  mine: () => request('GET', '/orders/me'),
  get: (orderId) => request('GET', `/orders/${orderId}`),
  sales: (eventId) => request('GET', `/orders/events/${eventId}/sales`),
};

// ---- tickets (contratos/tickets.md) ----
export const ticketsApi = {
  mine: (orderId) => request('GET', `/tickets/me${orderId ? `?orderId=${orderId}` : ''}`),

  /**
   * Un <a href> no envía el header Authorization, por eso el PDF se descarga con fetch
   * y se guarda como archivo desde un Blob (contrato de tickets, regla 3).
   */
  async download(ticket) {
    const path = ticket.downloadUrl?.replace(/^\/api/, '') || `/tickets/${ticket.ticketId}/pdf`;
    const blob = await request('GET', path, { raw: true });
    const ext = blob.type === 'application/pdf' ? 'pdf' : 'txt';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ticket.code}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

// ---- checkin (contratos/checkin.md) ----
export const checkinApi = {
  scan: (code, eventId) => request('POST', '/checkin/scan', { body: { code, eventId } }),
  stats: (eventId) => request('GET', `/checkin/events/${eventId}/stats`),
};
