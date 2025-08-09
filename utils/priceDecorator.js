// backend/utils/priceDecorator.js

const { parseCOPString, formatCOP } = require('./priceHelpers');

// --- 1. Definimos las reglas de precios aquí temporalmente ---
const PRICING_RULES = {
  // key: nombre del 'warehouse' en minúsculas
  // value: { operation: 'add'/'subtract', percentage: 0.XX }
  'marpico':      { operation: 'subtract', percentage: 0.25 }, // -25%
  'promoopcion':  { operation: 'subtract', percentage: 0.16 }, // -16%
  'cdo':          { operation: 'add',      percentage: 0.02 }, // +2%
  'boton promo':  { operation: 'add',      percentage: 0.20 }, // +20%
  // 'shopify' es el providerName, pero el warehouse es 'Boton Promo'
};

/**
 * Aplica las reglas de negocio para calcular el precio público basado en el precio de bodega.
 * @param {number} basePrice - El precio numérico de la bodega.
 * @param {string} warehouse - El nombre del proveedor (ej: 'Marpico', 'CDO').
 * @returns {number} El precio público calculado.
 */
function calculatePublicPrice(basePrice, warehouse) {
  if (!basePrice || !warehouse) {
    return basePrice; // Si no hay precio o bodega, no hacer nada
  }

  const warehouseKey = warehouse.toLowerCase();
  const rule = PRICING_RULES[warehouseKey];

  if (!rule) {
    return basePrice; // Si no hay regla para esta bodega, devolver el precio base
  }

  let finalPrice;
  if (rule.operation === 'add') {
    finalPrice = basePrice * (1 + rule.percentage);
  } else if (rule.operation === 'subtract') {
    finalPrice = basePrice * (1 - rule.percentage);
  } else {
    finalPrice = basePrice;
  }
  
  // Redondear a 2 decimales para evitar problemas de flotantes
  return Math.round(finalPrice * 100) / 100;
}

/**
 * Decora un objeto de producto con los campos `warehousePrice` y `publicPrice` formateados.
 * @param {object} product - El objeto de producto de Sequelize.
 * @returns {object} El producto decorado.
 */
function decorateWithPrices(product) {
  const productJSON = product.toJSON ? product.toJSON() : product;

  // El 'price.Precio' es el que viene de la API del proveedor
  const basePriceString = productJSON.price?.Precio || '0';
  const basePriceNum = parseCOPString(basePriceString);
  
  if (isNaN(basePriceNum)) {
    return {
      ...productJSON,
      warehousePrice: 'N/A',
      publicPrice: 'N/A',
    };
  }

  // El precio de bodega es el precio base, formateado.
  const warehousePriceFormatted = formatCOP(basePriceNum);

  // Calculamos el precio público usando nuestra nueva lógica.
  const publicPriceNum = calculatePublicPrice(basePriceNum, productJSON.warehouse);
  const publicPriceFormatted = formatCOP(publicPriceNum);

  return {
    ...productJSON,
    warehousePrice: warehousePriceFormatted, // ej: "$100.000"
    publicPrice: publicPriceFormatted,      // ej: "$75.000"
  };
}

module.exports = decorateWithPrices;