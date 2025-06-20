const nodemailer = require('nodemailer');
require('dotenv').config();

const createTransporter = () => {
  const config = {
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT, 10),
    secure: process.env.SMTP_SECURE === 'true', 
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    tls: {
      rejectUnauthorized: false, 
    },
  };

  console.log('[MailConfig] Creando transporter con host:', config.host);
  
  return nodemailer.createTransporter(config);
};

const verifyTransporter = async (transporter) => {
  try {
    await transporter.verify();
    console.log('[MailConfig] Servidor SMTP listo para enviar emails');
    return true;
  } catch (error) {
    console.error('[MailConfig] Error verificando servidor SMTP:', error);
    return false;
  }
};

module.exports = {
  createTransporter,
  verifyTransporter,
};