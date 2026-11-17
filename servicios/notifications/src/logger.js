// Logs en consola con fecha, nivel y mensaje (acuerdos globales, sección 10).
const config = require('./config');

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const minLevel = LEVELS[config.logLevel] ?? LEVELS.info;

function log(level, message, requestId) {
  if (LEVELS[level] < minLevel) return;
  const rid = requestId ? ` [${requestId}]` : '';
  const line = `${new Date().toISOString()} ${level.toUpperCase()} [${config.serviceName}]${rid} ${message}`;
  if (level === 'error') console.error(line);
  else console.log(line);
}

module.exports = {
  debug: (msg, rid) => log('debug', msg, rid),
  info: (msg, rid) => log('info', msg, rid),
  warn: (msg, rid) => log('warn', msg, rid),
  error: (msg, rid) => log('error', msg, rid),
};
