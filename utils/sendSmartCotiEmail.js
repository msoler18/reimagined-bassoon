require('dotenv').config();
const sgMail = require('@sendgrid/mail');

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const sendSmartCotiEmail = async (smartCotiData) => {
  const {
    name,
    phone,
    email,
    company,
    nit,
    address,
    budget,
    note,
    requiredQuantity,
    maxUnitPrice,
    requiredProduct
  } = smartCotiData;

  const formattedBudget = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(budget);

  const formattedMaxPrice = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(maxUnitPrice);

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#333;">
      <h2 style="color:#d32f2f;">🚀 Cotización Rápida (Smart Coti)</h2>
      
      <div style="background:#f5f5f5;padding:15px;border-radius:8px;margin:20px 0;">
        <h3 style="color:#333;margin-top:0;">Solicitud del Cliente</h3>
        <p style="margin:5px 0;"><strong>Cantidad requerida:</strong> ${requiredQuantity} unidades</p>
        <p style="margin:5px 0;"><strong>Precio máximo por unidad:</strong> ${formattedMaxPrice}</p>
        <div style="margin-top:10px;">
          <strong>Producto requerido:</strong>
          <div style="background:white;padding:10px;border-radius:5px;margin-top:5px;">
            ${requiredProduct.replace(/\n/g, '<br>')}
          </div>
        </div>
      </div>

      <div style="background:#fff;border:1px solid #ddd;padding:15px;border-radius:8px;margin:20px 0;">
        <h3 style="color:#333;margin-top:0;">Información del Cliente</h3>
        <table style="width:100%;">
          <tr>
            <td style="padding:5px 0;"><strong>Empresa:</strong></td>
            <td>${company}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>Nombre:</strong></td>
            <td>${name}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>Teléfono:</strong></td>
            <td>${phone}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>Email:</strong></td>
            <td><a href="mailto:${email}" style="color:#d32f2f;">${email}</a></td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>NIT/Cédula:</strong></td>
            <td>${nit || 'No especificado'}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>Dirección:</strong></td>
            <td>${address || 'No especificada'}</td>
          </tr>
          <tr>
            <td style="padding:5px 0;"><strong>Presupuesto total:</strong></td>
            <td style="font-size:1.1em;color:#d32f2f;"><strong>${formattedBudget}</strong></td>
          </tr>
        </table>
      </div>

      ${note ? `
      <div style="background:#fff3cd;border:1px solid #ffeaa7;padding:15px;border-radius:8px;margin:20px 0;">
        <h4 style="color:#856404;margin-top:0;">📝 Nota adicional del cliente:</h4>
        <p style="color:#856404;margin:0;">${note}</p>
      </div>
      ` : ''}

      <hr style="border:none;border-top:2px solid #ddd;margin:30px 0;">
      
      <p style="font-size:0.9em;color:#666;">
        Esta cotización fue generada a través del sistema Smart Coti - Cotización Rápida.
      </p>
    </div>
  `;

  const msg = {
    to: process.env.EMAIL_USER || 'cotizaciones@en-stock.com',
    from: process.env.EMAIL_USER || 'cotizaciones@en-stock.com',
    subject: '🚀 Nueva Smart Coti - Cotización Rápida',
    html,
  };

  console.log('[sendSmartCotiEmail] Preparando para enviar correo. MSG:', {
    to: msg.to, from: msg.from, subject: msg.subject
  });

  try {
    const [response] = await sgMail.send(msg);
    console.log('[sendSmartCotiEmail] Enviado. SendGrid status:', response.statusCode);
  } catch (err) {
    console.error('[sendSmartCotiEmail] Error al enviar correo:', {
      message: err.message,
      response: err.response && err.response.body
    });
    throw err;
  }
};

module.exports = sendSmartCotiEmail;