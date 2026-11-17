require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
}

function service(urlVar, timeoutVar, defaultMs) {
  return {
    url: required(urlVar).replace(/\/+$/, ''),
    timeoutMs: Number(process.env[timeoutVar] || defaultMs),
  };
}

const jwtSecret = required('JWT_SECRET');
if (jwtSecret.length < 32) {
  throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
}

module.exports = {
  serviceName: 'orders',
  port: Number(process.env.PORT || 3003),
  logLevel: process.env.LOG_LEVEL || 'info',
  db: {
    host: required('DB_HOST'),
    port: Number(process.env.DB_PORT || 5432),
    database: required('DB_NAME'),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
  },
  jwtSecret,
  internalApiKey: required('INTERNAL_API_KEY'),
  services: {
    events: service('EVENTS_URL', 'EVENTS_TIMEOUT_MS', 3000),
    payments: service('PAYMENTS_URL', 'PAYMENTS_TIMEOUT_MS', 5000),
    tickets: service('TICKETS_URL', 'TICKETS_TIMEOUT_MS', 10000),
    notifications: service('NOTIFICATIONS_URL', 'NOTIFICATIONS_TIMEOUT_MS', 3000),
  },
};
