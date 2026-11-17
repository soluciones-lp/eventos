// API SIMULADA: imita las rutas públicas de los contratos dentro del navegador.
// Solo se usa con VITE_USE_MOCKS=true. Permite desarrollar la web antes de que los otros
// grupos terminen sus servicios. Los datos se guardan en localStorage.
//
// Cuentas de prueba (contraseña: demo1234):
//   cliente@demo.com · organizador@demo.com · portero@demo.com
// Regla de payments: una tarjeta terminada en 0000 se rechaza.
import { uuid } from '../utils/uuid.js';

const KEY = 'entradasya.mock.v1';
const DEMO_PASSWORD = 'demo1234';
const LATENCY_MS = 300;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const round2 = (n) => Math.round(n * 100) / 100;

function daysFromNow(days, hour = 20) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = 'EY-' + Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  } while (db?.tickets.some((t) => t.code === code));
  return code;
}

function seed() {
  const created = nowIso();
  const user = (name, email, role) => ({ userId: uuid(), name, email, role, password: DEMO_PASSWORD, createdAt: created });
  const cliente = user('Carla Cliente', 'cliente@demo.com', 'cliente');
  const organizador = user('Óscar Organizador', 'organizador@demo.com', 'organizador');
  const portero = user('Pedro Portero', 'portero@demo.com', 'portero');

  const sector = (name, price, capacity, available = capacity) => ({ sectorId: uuid(), name, price, capacity, available });
  const event = (name, venue, days, status, sectors, description) => ({
    eventId: uuid(), organizerId: organizador.userId, name, description, date: daysFromNow(days), venue,
    imageUrl: null, status, sectors, currency: 'BOB', createdAt: created,
  });

  return {
    users: [cliente, organizador, portero],
    events: [
      event('Festival de Rock Andino', 'Estadio Hernando Siles, La Paz', 20, 'published',
        [sector('General', 120, 500), sector('Preferencia', 250, 200), sector('VIP', 450, 50, 2)],
        'Tres escenarios y doce bandas nacionales. El sector VIP está casi agotado: sirve para probar "Agotado".'),
      event('Feria del Libro', 'Campo Ferial Chuquiago Marka, La Paz', 35, 'published',
        [sector('Entrada general', 20, 1000)],
        'Presentaciones, charlas y firmas de autores.'),
      event('Charla: Contenedores en producción', 'Auditorio de la UMSA', 10, 'draft',
        [sector('General', 50, 100)],
        'Borrador: todavía no aparece en la cartelera.'),
    ],
    orders: [],
    tickets: [],
    checkins: [],
  };
}

let db = null;
db = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* sin almacenamiento o datos corruptos */
  }
  return seed();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* sin almacenamiento: los datos duran hasta recargar */
  }
}

export function resetMock() {
  db = seed();
  save();
}

// ---- JWT simulado: misma forma que el de auth (la firma no es real) ----
function b64url(obj) {
  let bin = '';
  new TextEncoder().encode(JSON.stringify(obj)).forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function tokenFor(u) {
  const iat = Math.floor(Date.now() / 1000);
  const payload = { sub: u.userId, name: u.name, email: u.email, role: u.role, iat, exp: iat + 24 * 3600 };
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.firma-simulada`;
}

function userFromHeaders(headers) {
  const token = (headers.Authorization || '').replace(/^Bearer /, '');
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
    return payload.exp * 1000 > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

// ---- Respuestas con el formato del contrato ----
const ok = (status, body) => ({ status, body });
const fail = (status, error, message, details) => ({ status, body: { error, message, ...(details && { details }) } });
const publicUser = ({ password, ...u }) => u; // eslint-disable-line no-unused-vars
const findEvent = (id) => db.events.find((e) => e.eventId === id);
const ticketView = (t) => ({ ...t, downloadUrl: `/api/tickets/${t.ticketId}/pdf` });

function orderView(o) {
  const { idempotencyKey, ...rest } = o; // eslint-disable-line no-unused-vars
  const tickets = db.tickets
    .filter((t) => t.orderId === o.orderId)
    .map((t) => ({ ticketId: t.ticketId, code: t.code, downloadUrl: `/api/tickets/${t.ticketId}/pdf` }));
  return { ...rest, tickets };
}

function validateEvent(body, { partial = false } = {}) {
  const has = (k) => body[k] !== undefined;
  if (!partial || has('name')) if (!body.name?.trim()) return 'El nombre es obligatorio';
  if (!partial || has('venue')) if (!body.venue?.trim()) return 'El lugar es obligatorio';
  if (!partial || has('date')) if (!body.date || new Date(body.date) <= new Date()) return 'La fecha debe ser futura';
  if (!partial || has('sectors')) {
    if (!Array.isArray(body.sectors) || body.sectors.length === 0) return 'Debe haber al menos un sector';
    for (const s of body.sectors) {
      if (!s.name?.trim() || !(Number(s.price) > 0) || !(Number(s.capacity) >= 1)) return 'Cada sector necesita nombre, precio > 0 y cupo ≥ 1';
    }
  }
  return null;
}

const toSectors = (sectors) => sectors.map((s) => ({
  sectorId: uuid(), name: s.name.trim(), price: round2(Number(s.price)), capacity: Number(s.capacity), available: Number(s.capacity),
}));

// ---- Rutas: [método, patrón, roles, handler] ----
// roles: null = pública · [] = cualquier usuario con sesión · ['organizador'] = ese rol
const routes = [
  // auth
  ['POST', /^\/auth\/register$/, null, ({ body }) => {
    const { name, email, password, role = 'cliente' } = body;
    if (!name?.trim() || !email?.includes('@') || !password || password.length < 8 || !['cliente', 'organizador', 'portero'].includes(role)) {
      return fail(400, 'VALIDATION_ERROR', 'Revisa los datos: la contraseña debe tener al menos 8 caracteres');
    }
    const mail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email === mail)) return fail(409, 'EMAIL_TAKEN', 'El correo ya está registrado');
    const u = { userId: uuid(), name: name.trim(), email: mail, role, password, createdAt: nowIso() };
    db.users.push(u);
    return ok(201, { user: publicUser(u), token: tokenFor(u) });
  }],
  ['POST', /^\/auth\/login$/, null, ({ body }) => {
    const u = db.users.find((x) => x.email === String(body.email || '').trim().toLowerCase());
    if (!u || u.password !== body.password) return fail(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');
    return ok(200, { user: publicUser(u), token: tokenFor(u) });
  }],
  ['GET', /^\/auth\/me$/, [], ({ user }) => {
    const u = db.users.find((x) => x.userId === user.sub);
    return u ? ok(200, publicUser(u)) : fail(404, 'NOT_FOUND', 'Usuario no encontrado');
  }],

  // events
  ['GET', /^\/events$/, null, () => ok(200, {
    items: db.events.filter((e) => e.status === 'published').sort((a, b) => a.date.localeCompare(b.date)),
  })],
  ['GET', /^\/events\/mine$/, ['organizador'], ({ user }) => ok(200, {
    items: db.events.filter((e) => e.organizerId === user.sub).sort((a, b) => a.date.localeCompare(b.date)),
  })],
  ['GET', /^\/events\/([^/]+)$/, null, ({ params: [id], user }) => {
    const e = findEvent(id);
    if (!e || (e.status === 'draft' && e.organizerId !== user?.sub)) return fail(404, 'EVENT_NOT_FOUND', 'El evento no existe');
    return ok(200, e);
  }],
  ['POST', /^\/events$/, ['organizador'], ({ body, user }) => {
    const problem = validateEvent(body);
    if (problem) return fail(400, 'VALIDATION_ERROR', problem);
    const e = {
      eventId: uuid(), organizerId: user.sub, name: body.name.trim(), description: body.description || '',
      date: body.date, venue: body.venue.trim(), imageUrl: body.imageUrl || null, status: 'draft',
      sectors: toSectors(body.sectors), currency: 'BOB', createdAt: nowIso(),
    };
    db.events.push(e);
    return ok(201, e);
  }],
  ['PATCH', /^\/events\/([^/]+)$/, ['organizador'], ({ params: [id], body, user }) => {
    const e = findEvent(id);
    if (!e) return fail(404, 'EVENT_NOT_FOUND', 'El evento no existe');
    if (e.organizerId !== user.sub) return fail(403, 'FORBIDDEN', 'El evento pertenece a otro organizador');
    if (body.sectors && e.status !== 'draft') return fail(409, 'EVENT_NOT_EDITABLE', 'Los sectores solo se editan en borrador');
    const problem = validateEvent(body, { partial: true });
    if (problem) return fail(400, 'VALIDATION_ERROR', problem);
    for (const k of ['name', 'description', 'date', 'venue', 'imageUrl']) if (body[k] !== undefined) e[k] = body[k];
    if (body.sectors) e.sectors = toSectors(body.sectors);
    return ok(200, e);
  }],
  ['POST', /^\/events\/([^/]+)\/(publish|cancel)$/, ['organizador'], ({ params: [id, action], user }) => {
    const e = findEvent(id);
    if (!e) return fail(404, 'EVENT_NOT_FOUND', 'El evento no existe');
    if (e.organizerId !== user.sub) return fail(403, 'FORBIDDEN', 'El evento pertenece a otro organizador');
    const allowed = action === 'publish' ? ['draft'] : ['draft', 'published'];
    if (!allowed.includes(e.status)) return fail(409, 'INVALID_STATUS', 'No se puede cambiar el estado del evento');
    e.status = action === 'publish' ? 'published' : 'cancelled';
    return ok(200, e);
  }],

  // orders
  ['POST', /^\/orders$/, ['cliente'], ({ body, user, headers }) => {
    const { eventId, sectorId, quantity, card } = body;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 6 || !card?.number) {
      return fail(400, 'VALIDATION_ERROR', 'La cantidad debe estar entre 1 y 6');
    }
    const key = headers['Idempotency-Key'];
    const previous = key && db.orders.find((o) => o.userId === user.sub && o.idempotencyKey === key);
    if (previous) {
      return previous.status === 'paid'
        ? ok(201, orderView(previous))
        : fail(402, 'PAYMENT_REJECTED', 'El pago fue rechazado', { orderId: previous.orderId });
    }
    const event = findEvent(eventId);
    if (!event) return fail(404, 'EVENT_NOT_FOUND', 'El evento no existe');
    const sector = event.sectors.find((s) => s.sectorId === sectorId);
    if (!sector) return fail(404, 'SECTOR_NOT_FOUND', 'El sector no existe');
    if (event.status !== 'published') return fail(422, 'EVENT_NOT_AVAILABLE', 'El evento no está a la venta');
    if (sector.available < quantity) return fail(409, 'SOLD_OUT', 'Agotado', { available: sector.available });

    const created = nowIso();
    const order = {
      orderId: uuid(), userId: user.sub, idempotencyKey: key, status: 'pending',
      eventId, eventName: event.name, eventDate: event.date, venue: event.venue,
      sectorId, sectorName: sector.name, quantity, unitPrice: sector.price, total: round2(sector.price * quantity),
      currency: 'BOB', cardLast4: String(card.number).replace(/\D/g, '').slice(-4), emailSent: false,
      createdAt: created, updatedAt: created,
    };
    db.orders.push(order);

    // payments: tarjeta terminada en 0000 → rechazada (y events libera el cupo; aquí nunca se descontó)
    if (order.cardLast4 === '0000') {
      order.status = 'rejected';
      return fail(402, 'PAYMENT_REJECTED', 'El pago fue rechazado. Prueba con otra tarjeta.', { orderId: order.orderId });
    }

    sector.available -= quantity;
    order.status = 'paid';
    order.emailSent = true;
    for (let i = 0; i < quantity; i++) {
      db.tickets.push({
        ticketId: uuid(), code: newCode(), orderId: order.orderId, userId: user.sub, eventId,
        eventName: event.name, eventDate: event.date, venue: event.venue, sectorName: sector.name,
        status: 'valid', createdAt: created,
      });
    }
    return ok(201, orderView(order));
  }],
  ['GET', /^\/orders\/me$/, ['cliente'], ({ user }) => ok(200, {
    items: db.orders.filter((o) => o.userId === user.sub).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(orderView),
  })],
  ['GET', /^\/orders\/events\/([^/]+)\/sales$/, ['organizador'], ({ params: [eventId], user }) => {
    const e = findEvent(eventId);
    if (!e || e.organizerId !== user.sub) return fail(403, 'FORBIDDEN', 'El evento pertenece a otro organizador');
    const paid = db.orders.filter((o) => o.eventId === eventId && o.status === 'paid');
    const bySector = e.sectors.map((s) => {
      const os = paid.filter((o) => o.sectorId === s.sectorId);
      return {
        sectorId: s.sectorId, sectorName: s.name,
        ticketsSold: os.reduce((n, o) => n + o.quantity, 0),
        revenue: round2(os.reduce((n, o) => n + o.total, 0)),
      };
    });
    return ok(200, {
      eventId, currency: 'BOB', bySector,
      ticketsSold: bySector.reduce((n, s) => n + s.ticketsSold, 0),
      revenue: round2(bySector.reduce((n, s) => n + s.revenue, 0)),
    });
  }],
  ['GET', /^\/orders\/([^/]+)$/, ['cliente'], ({ params: [id], user }) => {
    const o = db.orders.find((x) => x.orderId === id && x.userId === user.sub);
    return o ? ok(200, orderView(o)) : fail(404, 'ORDER_NOT_FOUND', 'La compra no existe');
  }],

  // tickets
  ['GET', /^\/tickets\/me$/, ['cliente'], ({ user, query }) => {
    const orderId = query.get('orderId');
    return ok(200, {
      items: db.tickets
        .filter((t) => t.userId === user.sub && (!orderId || t.orderId === orderId))
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
        .map(ticketView),
    });
  }],
  ['GET', /^\/tickets\/([^/]+)\/pdf$/, ['cliente'], ({ params: [id], user }) => {
    const t = db.tickets.find((x) => x.ticketId === id && x.userId === user.sub);
    if (!t) return fail(404, 'TICKET_NOT_FOUND', 'La entrada no existe');
    const text = `ENTRADA SIMULADA (el PDF real lo genera el servicio tickets)\n\n${t.eventName}\n${t.venue}\nSector: ${t.sectorName}\n\nCódigo: ${t.code}\n`;
    return ok(200, new Blob([text], { type: 'text/plain' }));
  }],

  // checkin
  ['POST', /^\/checkin\/scan$/, ['portero'], ({ body, user }) => {
    const code = String(body.code || '').trim().toUpperCase();
    if (!code || !body.eventId) return fail(400, 'VALIDATION_ERROR', 'Faltan el código o el evento');
    const reject = (reason, message, extra = {}) => ok(200, { result: 'rejected', reason, message, code, ...extra });
    const t = db.tickets.find((x) => x.code === code);
    if (!t) return reject('INVALID_CODE', 'Código inválido');
    if (t.eventId !== body.eventId) return reject('WRONG_EVENT', 'La entrada es de otro evento');
    if (t.status !== 'valid') return reject('TICKET_CANCELLED', 'Entrada anulada');
    const previous = db.checkins.find((c) => c.ticketId === t.ticketId);
    if (previous) return reject('ALREADY_USED', 'Entrada ya utilizada', { firstCheckInAt: previous.checkedInAt });
    const checkedInAt = nowIso();
    db.checkins.push({ ticketId: t.ticketId, eventId: t.eventId, code, gatekeeperId: user.sub, checkedInAt });
    return ok(200, {
      result: 'allowed', message: 'Ingreso permitido', code, ticketId: t.ticketId,
      eventId: t.eventId, sectorName: t.sectorName, checkedInAt,
    });
  }],
  ['GET', /^\/checkin\/events\/([^/]+)\/stats$/, ['portero', 'organizador'], ({ params: [eventId] }) => {
    const list = db.checkins.filter((c) => c.eventId === eventId);
    return ok(200, {
      eventId, checkedIn: list.length,
      lastCheckInAt: list.length ? list.map((c) => c.checkedInAt).sort().at(-1) : null,
    });
  }],
];

export async function mockRequest(method, fullPath, body, headers) {
  await wait(LATENCY_MS);
  const [path, qs] = fullPath.split('?');
  const query = new URLSearchParams(qs || '');
  const user = userFromHeaders(headers);

  for (const [verb, pattern, roles, handler] of routes) {
    const match = path.match(pattern);
    if (verb !== method || !match) continue;
    if (roles) {
      if (!user) return fail(401, 'UNAUTHORIZED', 'Debes iniciar sesión');
      if (roles.length && !roles.includes(user.role)) return fail(403, 'FORBIDDEN', 'No tienes permiso para esta acción');
    }
    const res = handler({ params: match.slice(1), body: body ?? {}, user, query, headers });
    save();
    // Copia para que la pantalla no modifique la "base de datos" simulada por accidente.
    return res.body instanceof Blob ? res : { status: res.status, body: JSON.parse(JSON.stringify(res.body)) };
  }
  return fail(404, 'NOT_FOUND', 'Ruta no encontrada');
}
