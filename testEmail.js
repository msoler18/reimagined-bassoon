require('dotenv').config();
const sgMail = require('@sendgrid/mail');

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const testEmail = async () => {
  const msg = {
    to: 'cotizaciones@en-stock.com',
    from: 'cotizaciones@en-stock.com',
    subject: 'Test Email - Debug',
    text: 'Este es un email de prueba',
    html: '<h1>Test Email</h1><p>Si recibes esto, SendGrid funciona correctamente.</p>',
  };

  try {
    const [response] = await sgMail.send(msg);
    console.log('Email enviado exitosamente');
    console.log('Status:', response.statusCode);
    console.log('Headers:', response.headers);
  } catch (error) {
    console.error('Error:', error);
    if (error.response) {
      console.error('Response body:', error.response.body);
    }
  }
};

testEmail();