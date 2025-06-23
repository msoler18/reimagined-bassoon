require('dotenv').config();
const { createTransporter, verifyTransporter } = require('../config/mailConfig');

const sendQuotationEmail = async (customerData, cartItems) => {
  const {
    name,
    phone,
    email,
    company,
    nit,
    address,
    budget,
    note
  } = customerData;

  const formattedBudget = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(budget);

  const productRows = cartItems.map(item => `
    <tr>
      <td style="padding:8px;border:1px solid #ddd;">
        <a href="${process.env.SITE_URL}/productos/${item.slug}"
           style="text-decoration:none;color:#333;">
          ${item.title} - ${item.reference}
        </a>
      </td>
      <td style="padding:8px;border:1px solid #ddd;">
        ${item.variation || 'N/A'}
      </td>
      <td style="padding:8px;border:1px solid #ddd;">
        ${item.quantity}
      </td>
      <td style="padding:8px;border:1px solid #ddd;">
        ${item.warehouse || 'N/A'}
      </td>
    </tr>
  `).join('');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#333;">
      <h2>Detalles de la Cotización</h2>

      <h3>Información del Cliente</h3>
      <p><strong>Nombre:</strong> ${name}</p>
      <p><strong>Teléfono:</strong> ${phone}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Empresa:</strong> ${company}</p>
      <p><strong>NIT:</strong> ${nit || 'No especificado'}</p>
      <p><strong>Dirección:</strong> ${address || 'No especificada'}</p>
      <p><strong>Presupuesto:</strong> ${formattedBudget}</p>
      <p><strong>Nota:</strong> ${note || 'Sin notas adicionales'}</p>

      <h3>Productos Solicitados</h3>
      <table style="border-collapse:collapse;width:100%;margin-top:10px;">
        <thead>
          <tr style="background:#f5f5f5;">
            <th style="padding:8px;border:1px solid #ddd;">Producto</th>
            <th style="padding:8px;border:1px solid #ddd;">Variación</th>
            <th style="padding:8px;border:1px solid #ddd;">Cantidad</th>
            <th style="padding:8px;border:1px solid #ddd;">Warehouse</th>
          </tr>
        </thead>
        <tbody>
          ${productRows}
        </tbody>
      </table>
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
    from: `"En Stock Promocionales" <${process.env.EMAIL_FROM || process.env.SMTP_USER}>`,
    to: primaryEmail,
    cc: ccEmails,
    subject: 'Nueva solicitud de cotización',
    html: html,
    text: `Nueva cotización de ${name} (${company}). Presupuesto: ${formattedBudget}`,
  };

  console.log('[sendQuotationEmail] Enviando email a:', mailOptions.to);
  if (bccEmails.length > 0) {
    console.log('[sendQuotationEmail] Con copia oculta a:', bccEmails.length, 'destinatarios');
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('[sendQuotationEmail] Email enviado exitosamente:', info.messageId);
    console.log('[sendQuotationEmail] Response:', info.response);
    return info;
  } catch (error) {
    console.error('[sendQuotationEmail] Error al enviar correo:', error);
    throw error;
  }
};

module.exports = sendQuotationEmail;