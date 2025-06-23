// backend/test-cc-emails.js
require('dotenv').config();
const nodemailer = require('nodemailer');

const testCCEmails = async () => {
  console.log('=== Prueba de Emails con CC ===\n');
  
  // Mostrar configuración
  console.log('📧 Configuración:');
  console.log('EMAIL_TO:', process.env.EMAIL_TO);
  console.log('EMAIL_CC:', process.env.EMAIL_CC);
  console.log('EMAIL_FROM:', process.env.EMAIL_FROM);
  
  // Parsear emails CC
  const ccEmails = process.env.EMAIL_CC ? process.env.EMAIL_CC.split(',').map(e => e.trim()) : [];
  console.log('\n📋 Emails CC parseados:', ccEmails);
  console.log('Cantidad de CC:', ccEmails.length);
  
  try {
    // Crear transporter con logs detallados
    const transporter = nodemailer.createTransport({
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
      logger: true, // Activar logs
      debug: true   // Activar debug
    });
    
    // Verificar conexión
    console.log('\n🔍 Verificando conexión...');
    await transporter.verify();
    console.log('✅ Conexión verificada');
    
    // Configurar email de prueba
    const mailOptions = {
      from: `"Test CC" <${process.env.EMAIL_FROM}>`,
      to: process.env.EMAIL_TO,
      cc: ccEmails,
      subject: `Prueba de CC - ${new Date().toLocaleTimeString('es-CO')}`,
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;">
          <h2>🧪 Prueba de Emails con CC</h2>
          <p><strong>Email principal (TO):</strong> ${process.env.EMAIL_TO}</p>
          <p><strong>Emails en copia (CC):</strong></p>
          <ul>
            ${ccEmails.map(email => `<li>${email}</li>`).join('')}
          </ul>
          <p><strong>Total destinatarios:</strong> ${1 + ccEmails.length}</p>
          <p><strong>Hora:</strong> ${new Date().toLocaleString('es-CO')}</p>
        </div>
      `,
      text: `Prueba de CC - TO: ${process.env.EMAIL_TO}, CC: ${ccEmails.join(', ')}`
    };
    
    console.log('\n📤 Enviando email...');
    console.log('TO:', mailOptions.to);
    console.log('CC:', mailOptions.cc);
    
    const info = await transporter.sendMail(mailOptions);
    
    console.log('\n✅ Email enviado exitosamente!');
    console.log('Message ID:', info.messageId);
    console.log('Accepted:', info.accepted);
    console.log('Response:', info.response);
    
    // Verificar destinatarios aceptados
    if (info.accepted) {
      console.log('\n📬 Destinatarios aceptados:');
      info.accepted.forEach(email => console.log('  ✓', email));
    }
    
    if (info.rejected && info.rejected.length > 0) {
      console.log('\n❌ Destinatarios rechazados:');
      info.rejected.forEach(email => console.log('  ✗', email));
    }
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.rejected) {
      console.error('Emails rechazados:', error.rejected);
    }
    console.error('\nDetalles completos:', error);
  }
};

// Ejecutar prueba
console.log('🚀 Iniciando prueba de CC...\n');
testCCEmails();