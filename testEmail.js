require('dotenv').config();
const nodemailer = require('nodemailer');

const testEmail = async () => {
  console.log('=== Prueba de Email - Promocionales En Stock ===\n');
  
  // Mostrar configuración actual
  console.log('📧 Configuración detectada:');
  console.log('SMTP Host:', process.env.SMTP_HOST);
  console.log('SMTP Port:', process.env.SMTP_PORT);
  console.log('SMTP User:', process.env.SMTP_USER);
  console.log('SMTP Pass:', process.env.SMTP_PASS ? '****' + process.env.SMTP_PASS.slice(-4) : 'NO DEFINIDA');
  console.log('Email FROM:', process.env.EMAIL_FROM);
  console.log('Email TO:', process.env.EMAIL_TO);
  console.log('Site URL:', process.env.SITE_URL);
  console.log('\n================================================\n');

  // Validar configuración
  if (!process.env.SMTP_PASS) {
    console.error('❌ ERROR: No se encontró SMTP_PASS en el archivo .env');
    console.error('Asegúrate de haber guardado el archivo .env y reiniciado el servidor');
    return;
  }

  try {
    // Crear transporter
    console.log('🔄 Creando conexión SMTP...');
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
      debug: true, // Activar debug
      logger: true // Activar logs
    });
    
    // Verificar conexión
    console.log('🔍 Verificando conexión con servidor SMTP...');
    await transporter.verify();
    console.log('✅ Conexión SMTP verificada correctamente\n');

    // Enviar email de prueba
    const mailOptions = {
      from: `"Promocionales En Stock" <${process.env.EMAIL_FROM}>`,
      to: process.env.EMAIL_TO,
      subject: 'Prueba de configuración - Sistema de Cotizaciones',
      html: `
        <div style="font-family:Arial,sans-serif;padding:20px;max-width:600px;margin:0 auto;">
          <h2 style="color:#d32f2f;">✅ Configuración Exitosa</h2>
          <p>Este es un email de prueba del sistema de cotizaciones.</p>
          
          <div style="background:#f5f5f5;padding:15px;border-radius:5px;margin:20px 0;">
            <h3 style="margin-top:0;">Detalles de configuración:</h3>
            <p><strong>Servidor:</strong> ${process.env.SMTP_HOST}</p>
            <p><strong>Puerto:</strong> ${process.env.SMTP_PORT}</p>
            <p><strong>Usuario:</strong> ${process.env.SMTP_USER}</p>
            <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-CO')}</p>
          </div>
          
          <p style="color:#666;font-size:12px;">
            Si recibes este email, tu configuración SMTP está funcionando correctamente.
          </p>
        </div>
      `,
      text: 'Prueba exitosa - Sistema de cotizaciones Promocionales En Stock'
    };

    console.log('📤 Enviando email de prueba...');
    const info = await transporter.sendMail(mailOptions);
    
    console.log('\n✅ ¡EMAIL ENVIADO EXITOSAMENTE!');
    console.log('Message ID:', info.messageId);
    console.log('Response:', info.response);
    console.log('\n📬 Revisa la bandeja de:', process.env.EMAIL_TO);

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    
    if (error.code === 'EAUTH') {
      console.error('\n🔐 Error de autenticación:');
      console.error('1. Verifica que la contraseña sea correcta');
      console.error('2. Asegúrate de usar la contraseña del EMAIL, no del panel');
      console.error('3. Confirma que el email existe en iPage');
    } else if (error.code === 'ESOCKET' || error.code === 'ECONNECTION') {
      console.error('\n🌐 Error de conexión:');
      console.error('1. Verifica tu conexión a internet');
      console.error('2. Confirma que el servidor SMTP sea correcto');
      console.error('3. Prueba con puerto 465 y SMTP_SECURE=true');
    } else {
      console.error('\n📋 Detalles completos del error:');
      console.error(error);
    }
  }
};

// Ejecutar prueba
console.log('🚀 Iniciando prueba de email...\n');
testEmail();