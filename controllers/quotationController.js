const Customer = require('../models/Customer');
const Quote = require('../models/Quote');
const QuoteItem = require('../models/QuoteItem');
const Product = require('../models/Product');
const sendQuotationEmail = require('../utils/sendQuotationEmail');
const sendSmartCotiEmail = require('../utils/sendSmartCotiEmail');

const sendQuotation = async (req, res) => {
  const { customerData, cartItems } = req.body;

  try {
    
    let customer = await Customer.findOne({ where: { email: customerData.email } });
    if (!customer) {
      customer = await Customer.create({
        name: customerData.name,
        phone: customerData.phone,
        email: customerData.email,
        company: customerData.company,
        nit: customerData.nit,
        address: customerData.address,
      });
    }

    
    const quote = await Quote.create({
      customer_id: customer.id,
      budget: customerData.budget, 
      note: customerData.note,
      status: 'pending',
    });

    
    for (const item of cartItems) {
      const productId = item.product_id || item.id; 
      if (!productId) {
        console.error(`Producto no tiene ID válido: ${JSON.stringify(item)}`);
        continue;
      }

      const product = await Product.findOne({ where: { id: productId } });
      if (product) {
        await QuoteItem.create({
          quote_id: quote.id,
          product_id: product.id,
          quantity: item.quantity,
          variation: item.variation,
        });
        console.log(`Producto agregado a la cotización: ${product.title}, Cantidad: ${item.quantity}`);
      } else {
        console.error(`Producto no encontrado para el ID: ${productId}`);
      }
    }


    await sendQuotationEmail(customerData, cartItems);

    res.status(201).json({ message: 'Cotización creada y enviada exitosamente', quoteId: quote.id });
  } catch (error) {
    console.error('Error al procesar la cotización:', error);
    res.status(500).json({ message: 'Error en el servidor al procesar la cotización' });
  }
};

const sendSmartCoti = async (req, res) => {
  const smartCotiData = req.body;

  try {
    await sendSmartCotiEmail(smartCotiData);

    res.status(200).json({ message: 'Cotización rápida enviada exitosamente' });
  } catch (error) {
    console.error('Error al procesar Smart Coti:', error);
    res.status(500).json({ message: 'Error en el servidor al procesar la cotización rápida' });
  }
};

module.exports = {
  sendQuotation,
  sendSmartCoti,
};
