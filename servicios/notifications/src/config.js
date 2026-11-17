require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
}

module.exports = {
  serviceName: 'notifications',
  port: Number(process.env.PORT || 3006),
  logLevel: process.env.LOG_LEVEL || 'info',
  smtp: {
    host: required('SMTP_HOST'),
    port: Number(process.env.SMTP_PORT || 1025),
  },
  mailFrom: required('MAIL_FROM'),
  webUrl: required('WEB_URL'),
  internalApiKey: required('INTERNAL_API_KEY'),
};
