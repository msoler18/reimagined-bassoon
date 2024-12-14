const nodemailer = require('nodemailer');
require('dotenv').config();

const transporter = nodemailer.createTransport({
  host: 'smtp.ipage.com',
  port: 587,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendQuotationEmail = async (customerData, cartItems) => {
  const { name, phone, email, company, nit, address, budget, note } = customerData;

  const formattedBudget = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(budget);

  const productRows = cartItems.map((item) => {
    return `
      <tr>
        <td style="padding: 8px; border: 1px solid #ddd;">
          <a href="${process.env.SITE_URL}/productos/${item.slug}" style="text-decoration: none; color: #333;">
            ${item.title}
          </a>
        </td>
        <td style="padding: 8px; border: 1px solid #ddd;">${item.variation || 'N/A'}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${item.quantity}</td>
        <td style="padding: 8px; border: 1px solid #ddd;">${item.warehouse || 'N/A'}</td>
      </tr>
    `;
  }).join('');

  const mailOptions = {
    from: 'cotizaciones@en-stock.com',
    to: 'cotizaciones@en-stock.com',
    subject: 'Nueva solicitud de cotización',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #333;">
        <h2>Detalles de la Cotización</h2>
        
        <h3>Información del Cliente</h3>
        <p><strong>Nombre:</strong> ${name}</p>
        <p><strong>Teléfono:</strong> ${phone}</p>
        <p><strong>Email:</strong> ${email}</p>
        <p><strong>Empresa:</strong> ${company}</p>
        <p><strong>NIT o Cédula:</strong> ${nit}</p>
        <p><strong>Dirección:</strong> ${address}</p>
        <p><strong>Presupuesto:</strong> ${formattedBudget}</p>
        <p><strong>Nota:</strong> ${note}</p>
        
        <h3>Productos Solicitados</h3>
        <table style="border-collapse: collapse; width: 100%; margin-top: 10px;">
          <thead>
            <tr style="background-color: #f5f5f5;">
              <th style="padding: 8px; border: 1px solid #ddd;">Producto</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Variación</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Cantidad</th>
              <th style="padding: 8px; border: 1px solid #ddd;">Warehouse</th>
            </tr>
          </thead>
          <tbody>
            ${productRows}
          </tbody>
        </table>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
};

module.exports = sendQuotationEmail;
