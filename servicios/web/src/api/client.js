// Única puerta hacia los servicios. Todas las llamadas pasan por request().
// - Agrega el JWT (Authorization: Bearer ...)
// - Convierte cualquier respuesta 4xx/5xx en ApiError con el formato del contrato
//   { error, message, details } (acuerdos globales, sección 2).
// - Con VITE_USE_MOCKS=true responde la API simulada (mock.js) en lugar de llamar a /api.
//   VITE_REAL_SERVICES=auth,events  → esos servicios se llaman de verdad aunque el resto siga simulado.
//   Así la web se conecta servicio por servicio, a medida que cada grupo termina el suyo.
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
export const REAL_SERVICES = (import.meta.env.VITE_REAL_SERVICES || '')
  .split(',').map((s) => s.trim()).filter(Boolean);
const TOKEN_KEY = 'entradasya.token';
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(status, error, message, details) {
    super(message);
    this.status = status;
    this.error = error; // código del contrato: SOLD_OUT, PAYMENT_REJECTED, ...
    this.details = details;
  }
}

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sin almacenamiento: la sesión dura solo mientras la pestaña esté abierta */
  }
}

/**
 * @param {string} method  'GET' | 'POST' | 'PATCH' ...
 * @param {string} path    ruta SIN /api, por ejemplo '/orders/me'
 * @param {{ body?: any, headers?: object, raw?: boolean }} options  raw=true devuelve un Blob (PDF)
 */
export async function request(method, path, { body, headers = {}, raw = false } = {}) {
  const token = getToken();
  const allHeaders = {
    ...(body !== undefined && { 'Content-Type': 'application/json' }),
    ...(token && { Authorization: `Bearer ${token}` }),
    ...headers,
  };

  let status;
  let data;

  const service = path.split('/')[1]; // '/auth/login' → 'auth'
  if (USE_MOCKS && !REAL_SERVICES.includes(service)) {
    // Import dinámico: con VITE_USE_MOCKS=false el código simulado no se descarga.
    const { mockRequest } = await import('./mock.js');
    ({ status, body: data } = await mockRequest(method, path, body, allHeaders));
  } else {
    let res;
    try {
      res = await fetch(`/api${path}`, {
        method,
        headers: allHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const message = err.name === 'TimeoutError'
        ? 'El servidor tardó demasiado en responder'
        : 'No se pudo conectar con el servidor';
      throw new ApiError(0, 'NETWORK_ERROR', message);
    }
    status = res.status;
    if (raw && res.ok) {
      data = await res.blob();
    } else {
      const text = await res.text();
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null; // por ejemplo, la página de error 502 de Nginx
      }
    }
  }

  if (status === 401 && token) {
    // El token venció o es inválido: cerrar sesión en toda la app.
    setToken(null);
    window.dispatchEvent(new Event('auth:expired'));
  }

  if (status >= 400) {
    const fallback = status >= 500 ? 'El servicio no está disponible. Intenta más tarde.' : `Error ${status}`;
    throw new ApiError(status, data?.error || 'HTTP_ERROR', data?.message || fallback, data?.details);
  }
  return data;
}
