const nodemailer = require('nodemailer');
const config = require('./config');

// Mailpit no usa TLS ni pide usuario. Los timeouts son cortos para que, si Mailpit
// no responde, se falle rápido y orders no se quede esperando (contrato, regla 2).
const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: false,
  connectionTimeout: 3000,
  greetingTimeout: 3000,
  socketTimeout: 5000,
});

module.exports = transporter;
