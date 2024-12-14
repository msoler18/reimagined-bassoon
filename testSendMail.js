const sendQuotationEmail = require('./utils/sendQuotationEmail');

const testSendEmail = async () => {
  try {
    await sendQuotationEmail(
      {
        name: 'Test Name',
        phone: '123456789',
        company: 'Test Company',
        nit: '123456789',
        address: 'Test Address',
        budget: '10000',
        note: 'Test Note',
      },
      [
        { title: 'Product 1', quantity: 2, variation: 'Color: Rojo' },
        { title: 'Product 2', quantity: 1, variation: 'Size: L' },
      ]
    );
    console.log('Correo enviado exitosamente');
  } catch (error) {
    console.error('Error en el envío de correo:', error);
  }
};

testSendEmail();
