/**
 * priceDecorator.js
 * ---------------------------------------------------
 * Add publicPrice and warehousePrice for a
 * Sequelize Product Model, without persist on BD.
 */
require('dotenv').config();
const { parseCOPString, formatCOP } = require('./priceHelpers');

const MARKUP = parseFloat(process.env.PRICE_MARKUP_PERCENT || '0.20'); 

const decorateWithPrices = (product, isAuthenticated = false) => {
  if (!product || !product.price?.Precio) return product;

  const baseNumber = parseCOPString(product.price.Precio);
  if (Number.isNaN(baseNumber)) return product;

  const publicNumber = Math.round(baseNumber * (1 + MARKUP));

  product.setDataValue('publicPrice', formatCOP(publicNumber));
  if (isAuthenticated) product.setDataValue('warehousePrice', formatCOP(baseNumber));

  return product;
};

module.exports = decorateWithPrices;
