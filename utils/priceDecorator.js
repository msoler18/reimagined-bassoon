// backend/utils/priceDecorator.js

const { parseCOPString, formatCOP } = require('./priceHelpers');
const PricingRule = require('../models/PricingRule');

// --- 1. Caché en memoria para las reglas de precios ---
let pricingRulesCache = null;

/**
 * Carga las reglas de precios desde la BD y las guarda en caché.
 * La caché se invalida cada 5 minutos para recoger cambios sin sobrecargar la BD.
 */
async function getPricingRules() {
  if (pricingRulesCache) {
    return pricingRulesCache;
  }

  try {
    const rulesFromDB = await PricingRule.findAll({ where: { isEnabled: true } });
    const rulesMap = rulesFromDB.reduce((acc, rule) => {
      // Usamos el nombre del proveedor en minúsculas como clave
      acc[rule.providerName.toLowerCase()] = {
        operation: rule.operation,
        percentage: rule.percentage
      };
      return acc;
    }, {});

    pricingRulesCache = rulesMap;
    
    // Invalidar la caché después de 5 minutos
    setTimeout(() => {
      pricingRulesCache = null;
    }, 5 * 60 * 1000);

    return rulesMap;
  } catch (error) {
    console.error("Error fetching pricing rules:", error);
    return {}; // Devolver objeto vacío en caso de error
  }
}

// La función calculatePublicPrice se mantiene casi igual
async function calculatePublicPrice(basePrice, warehouse) {
  if (!basePrice || !warehouse) return basePrice;
  
  const rules = await getPricingRules(); // <-- Obtenemos las reglas de la caché/BD
  const warehouseKey = warehouse.toLowerCase();
  const rule = rules[warehouseKey];

  if (!rule) return basePrice;
  
  let finalPrice;
  if (rule.operation === 'add') {
    finalPrice = basePrice * (1 + rule.percentage);
  } else if (rule.operation === 'subtract') {
    finalPrice = basePrice * (1 - rule.percentage);
  } else {
    finalPrice = basePrice;
  }
  
  return Math.round(finalPrice * 100) / 100;
}

// La función decorateWithPrices ahora debe ser asíncrona
async function decorateWithPrices(product) {
  const productJSON = product.toJSON ? product.toJSON() : product;
  const basePriceString = productJSON.price?.Precio || '0';
  const basePriceNum = parseCOPString(basePriceString);
  
  if (isNaN(basePriceNum)) {
    return { ...productJSON, warehousePrice: 'N/A', publicPrice: 'N/A' };
  }

  const warehousePriceFormatted = formatCOP(basePriceNum);
  
  // Ahora esperamos el resultado de esta función asíncrona
  const publicPriceNum = await calculatePublicPrice(basePriceNum, productJSON.warehouse);
  const publicPriceFormatted = formatCOP(publicPriceNum);

  return { ...productJSON, warehousePrice: warehousePriceFormatted, publicPrice: publicPriceFormatted };
}

module.exports = decorateWithPrices;