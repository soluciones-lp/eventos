// Piezas comunes que garantizan el contrato: X-Request-Id, formato de error y validación del JWT.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('./config');
const logger = require('./logger');

class ApiError extends Error {
  constructor(status, error, message, details) {
    super(message);
    this.status = status;
    this.error = error;
    this.details = details;
  }
}

// Express 4 no captura los errores de las funciones async: envuélvelas con esto.
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function requestId(req, res, next) {
  req.id = req.get('X-Request-Id') || crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  const start = Date.now();
  res.on('finish', () => {
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`, req.id);
  });
  next();
}

// requireAuth() → cualquier usuario con sesión; requireAuth('organizador') → solo ese rol.
function requireAuth(...roles) {
  return (req, res, next) => {
    const [scheme, token] = (req.get('Authorization') || '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'Debes iniciar sesión'));
    }
    try {
      req.user = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return next(new ApiError(401, 'UNAUTHORIZED', 'Sesión inválida o vencida'));
    }
    if (roles.length && !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'No tienes permiso para esta acción'));
    }
    next();
  };
}

function notImplemented(req, res, next) {
  next(new ApiError(501, 'NOT_IMPLEMENTED', `Falta implementar ${req.method} ${req.route.path}`));
}

function notFound(req, res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Ruta no encontrada'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    err = new ApiError(400, 'VALIDATION_ERROR', 'El cuerpo no es un JSON válido');
  }
  if (!(err instanceof ApiError)) {
    logger.error(err.stack || String(err), req.id);
    err = new ApiError(500, 'INTERNAL_ERROR', 'Error interno');
  }
  const body = { error: err.error, message: err.message };
  if (err.details) body.details = err.details;
  res.status(err.status).json(body);
}

module.exports = { ApiError, asyncHandler, requestId, requireAuth, notImplemented, notFound, errorHandler };
