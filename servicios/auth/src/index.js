const express = require('express');
const config = require('./config');
const logger = require('./logger');
const pool = require('./db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ApiError, asyncHandler, requestId, requireAuth, notFound, errorHandler } = require('./http');

const app = express();
app.use(express.json());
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

// ---- Rutas del contrato: ../../contratos/auth.md ----
const ROLES = ['cliente', 'organizador', 'portero'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_ROUNDS = 10;

// Fila de la base → objeto User del contrato (nunca incluye el hash).
function toUser(row) {
  return {
    userId: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function signToken(user) {
  return jwt.sign(
    { sub: user.userId, name: user.name, email: user.email, role: user.role },
    config.jwtSecret,
    { algorithm: 'HS256', expiresIn: config.jwtExpiresIn },
  );
}

function validationError(fields) {
  return new ApiError(400, 'VALIDATION_ERROR', 'Datos inválidos', { fields });
}

app.post('/auth/register', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const role = body.role === undefined || body.role === null ? 'cliente' : body.role;

  const fields = {};
  if (!name) fields.name = 'El nombre es obligatorio';
  else if (name.length > 100) fields.name = 'El nombre no puede pasar de 100 caracteres';
  if (!EMAIL_RE.test(email)) fields.email = 'El correo no es válido';
  if (password.length < 8) fields.password = 'La contraseña debe tener al menos 8 caracteres';
  else if (password.length > 72) fields.password = 'La contraseña no puede pasar de 72 caracteres';
  if (!ROLES.includes(role)) fields.role = `El rol debe ser uno de: ${ROLES.join(', ')}`;
  if (Object.keys(fields).length) throw validationError(fields);

  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  let row;
  try {
    ({ rows: [row] } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [name, email, hash, role],
    ));
  } catch (e) {
    if (e.code === '23505') throw new ApiError(409, 'EMAIL_TAKEN', 'El correo ya está registrado');
    throw e;
  }

  const user = toUser(row);
  logger.info(`usuario registrado ${user.userId} rol=${user.role}`, req.id);
  res.status(201).json({ user, token: signToken(user) });
}));

app.post('/auth/login', asyncHandler(async (req, res) => {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  const fields = {};
  if (!email) fields.email = 'El correo es obligatorio';
  if (!password) fields.password = 'La contraseña es obligatoria';
  if (Object.keys(fields).length) throw validationError(fields);

  const { rows: [row] } = await pool.query(
    'SELECT id, name, email, role, created_at, password_hash FROM users WHERE email = $1',
    [email],
  );
  // Mismo mensaje si el correo no existe o si la contraseña es incorrecta.
  const ok = row ? await bcrypt.compare(password, row.password_hash) : false;
  if (!ok) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');

  const user = toUser(row);
  res.json({ user, token: signToken(user) });
}));

app.get('/auth/me', requireAuth(), asyncHandler(async (req, res) => {
  const { rows: [row] } = await pool.query(
    'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
    [req.user.sub],
  );
  // Token válido pero usuario borrado: se trata como sesión inválida.
  if (!row) throw new ApiError(401, 'UNAUTHORIZED', 'Sesión inválida o vencida');
  res.json(toUser(row));
}));

app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => logger.info(`auth escuchando en el puerto ${config.port}`));
