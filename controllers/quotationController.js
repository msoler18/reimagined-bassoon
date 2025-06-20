const Product = require('../models/Product');
const sendQuotationEmail = require('../utils/sendQuotationEmail');
const sendSmartCotiEmail = require('../utils/sendSmartCotiEmail');

const sendQuotation = async (req, res) => {
  const { customerData, cartItems } = req.body;

  try {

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
