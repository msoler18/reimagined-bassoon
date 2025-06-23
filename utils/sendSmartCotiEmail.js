require('dotenv').config();
const { createTransporter, verifyTransporter } = require('../config/mailConfig');

const sendSmartCotiEmail = async (smartCotiData) => {
  const {
    name,
    phone,
    email,
    company,
    note,
    requiredQuantity,
    maxUnitPrice,
    requiredProduct
  } = smartCotiData;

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

  const transporter = createTransporter();
  
  const isReady = await verifyTransporter(transporter);
  if (!isReady) {
    throw new Error('El servidor de correo no está disponible');
  }

  const primaryEmail = process.env.EMAIL_TO || 'smartcoti@en-stock.com';
  const ccEmails = process.env.EMAIL_CC ? process.env.EMAIL_CC.split(',').map(e => e.trim()) : [];

  const mailOptions = {
    from: `"En Stock - Smart Coti" <${process.env.EMAIL_FROM || process.env.SMTP_USER}>`,
    to: primaryEmail,
    cc: ccEmails,
    subject: '🚀 Nueva Smart Coti - Cotización Rápida',
    html: html,
    text: `Nueva cotización rápida de ${name} (${company}). Cantidad: ${requiredQuantity} unidades. Precio máximo: ${formattedMaxPrice}`,
  };

  console.log('[sendSmartCotiEmail] Enviando email a:', mailOptions.to);
  if (ccEmails.length > 0) {
    console.log('[sendSmartCotiEmail] Con copia a:', ccEmails.join(', '));
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('[sendSmartCotiEmail] Email enviado exitosamente:', info.messageId);
    console.log('[sendSmartCotiEmail] Response:', info.response);
    return info;
  } catch (error) {
    console.error('[sendSmartCotiEmail] Error al enviar correo:', error);
    throw error;
  }
};

module.exports = sendSmartCotiEmail;