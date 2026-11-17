// Llamadas a otros servicios: siempre con timeout, X-Internal-Token y X-Request-Id.
// Esta parte ya funciona; úsala desde las rutas.
const config = require('./config');
const logger = require('./logger');

class ServiceUnavailableError extends Error {
  constructor(service, cause) {
    super(`${service} no responde: ${cause}`);
    this.service = service;
  }
}

/**
 * Llama a otro servicio y devuelve { status, body }.
 * - Las respuestas 4xx y 5xx NO lanzan error: revisa `status` y `body.error`.
 * - Si hay timeout o no hay conexión, lanza ServiceUnavailableError (→ responde 503).
 *
 * Ejemplo:
 *   const r = await call('events', 'POST', `/events/${eventId}/sectors/${sectorId}/reserve`,
 *                        { orderId, quantity }, { requestId: req.id });
 *   if (r.status === 409) { ... SOLD_OUT ... }
 */
async function call(serviceName, method, path, body, { requestId, headers = {} } = {}) {
  const svc = config.services[serviceName];
  try {
    const res = await fetch(`${svc.url}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': config.internalApiKey,
        ...(requestId && { 'X-Request-Id': requestId }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(svc.timeoutMs),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  } catch (err) {
    const reason = err.name === 'TimeoutError' ? `timeout de ${svc.timeoutMs}ms` : err.message;
    logger.warn(`${serviceName} ${method} ${path} falló: ${reason}`, requestId);
    throw new ServiceUnavailableError(serviceName, reason);
  }
}

module.exports = { call, ServiceUnavailableError };
