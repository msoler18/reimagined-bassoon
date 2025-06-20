require('dotenv').config();
const nodemailer = require('nodemailer');

const testEmail = async () => {
  console.log('=== Prueba de configuración de email con iPage ===');
  console.log('SMTP Host:', process.env.SMTP_HOST);
  console.log('SMTP Port:', process.env.SMTP_PORT);
  console.log('SMTP User:', process.env.SMTP_USER);
  console.log('Email To:', process.env.EMAIL_TO);
  console.log('================================================\n');

  try {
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
    });
    
    console.log('Verificando conexión con servidor iPage...');
    await transporter.verify();
    console.log('✅ Conexión SMTP verificada correctamente');

    const mailOptions = {
      from: `"Test En Stock" <${process.env.EMAIL_FROM}>`,
      to: process.env.EMAIL_TO,
      subject: 'Prueba de configuración - En Stock Promocionales',
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;">
          <h2 style="color:#d32f2f;">✅ Configuración exitosa</h2>
          <p>Este es un email de prueba desde el sistema En Stock Promocionales.</p>
          <p><strong>Servidor:</strong> iPage (${process.env.SMTP_HOST})</p>
          <p><strong>Puerto:</strong> ${process.env.SMTP_PORT}</p>
          <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-CO')}</p>
          <hr>
          <p style="color:#666;font-size:12px;">
            Si recibes este email, la configuración SMTP está funcionando correctamente.
          </p>
        </div>
      `,
      text: 'Prueba de configuración exitosa - En Stock Promocionales'
    };

    console.log('Enviando email de prueba...');
    const info = await transporter.sendMail(mailOptions);
    
    console.log('\n✅ Email enviado exitosamente!');
    console.log('Message ID:', info.messageId);
    console.log('Response:', info.response);
    console.log('\nRevisa la bandeja de entrada de:', process.env.EMAIL_TO);

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    
    if (error.code === 'EAUTH') {
      console.error('\nError de autenticación. Posibles causas:');
      console.error('1. Contraseña incorrecta');
      console.error('2. El usuario no existe');
      console.error('3. Necesitas usar la contraseña del email, no la del panel de iPage');
    } else if (error.code === 'ECONNECTION') {
      console.error('\nError de conexión. Verifica:');
      console.error('1. El servidor SMTP (smtp.ipage.com)');
      console.error('2. El puerto (587 o 465)');
      console.error('3. Tu conexión a internet');
    }
  }
};

testEmail();