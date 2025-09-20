// backend/utils/priceDecorator.js

const { parseCOPString, formatCOP } = require('./priceHelpers');
const PricingRule = require('../models/PricingRule');

// Caché en memoria para las reglas de precios para no consultar la BD en cada petición
let pricingRulesCache = null;

/**
 * Limpia la caché de reglas de precios, forzando una recarga desde la BD en la próxima petición.
 * Se debe llamar cada vez que se actualiza una regla.
 */
function clearPricingRulesCache() {
  pricingRulesCache = null;
  console.log('[Cache] Pricing rules cache cleared.');
}

/**
 * Carga las reglas de precios desde la BD y las guarda en caché.
 * La caché se invalida automáticamente cada 5 minutos para recoger cambios si algo falla.
 */
async function getPricingRules() {
  // Si la caché ya existe, la devolvemos inmediatamente.
  if (pricingRulesCache) {
    return pricingRulesCache;
  }

  try {
    // Si no hay caché, vamos a la base de datos.
    const rulesFromDB = await PricingRule.findAll({ where: { isEnabled: true } });
    
    // Convertimos el array de reglas a un objeto para búsqueda rápida (O(1)).
    const rulesMap = rulesFromDB.reduce((acc, rule) => {
      // Usamos el nombre del proveedor en minúsculas como clave para consistencia.
      acc[rule.providerName.toLowerCase()] = {
        operation: rule.operation,
        percentage: rule.percentage
      };
      return acc;
    }, {});

    // Guardamos el mapa de reglas en la caché.
    pricingRulesCache = rulesMap;
    console.log('[Cache] Pricing rules loaded from DB and cached.');
    
    // Establecemos un temporizador para invalidar la caché después de 5 minutos.
    // Esto es una salvaguarda por si la invalidación manual falla.
    setTimeout(() => {
      pricingRulesCache = null;
    }, 5 * 60 * 1000);

    return rulesMap;
  } catch (error) {
    console.error("Error fetching pricing rules from DB:", error);
    return {}; // Devolver un objeto vacío en caso de error para no romper la app.
  }
}

/**
 * Calcula el precio público basado en el precio de bodega y las reglas de la BD.
 * @param {number} basePrice - El precio numérico de la bodega.
 * @param {string} warehouse - El nombre del proveedor (ej: 'Marpico', 'CDO').
 * @returns {Promise<number>} El precio público calculado.
 */
async function calculatePublicPrice(basePrice, warehouse) {
  if (!basePrice || !warehouse) {
    return basePrice;
  }
  
  const rules = await getPricingRules();
  const warehouseKey = warehouse.toLowerCase();
  const rule = rules[warehouseKey];

  if (!rule) {
    return basePrice; // Si no hay regla para esta bodega, devolver el precio base.
  }
  
  let finalPrice;
  if (rule.operation === 'add') {
    finalPrice = basePrice * (1 + rule.percentage);
  } else if (rule.operation === 'subtract') {
    finalPrice = basePrice * (1 - rule.percentage);
  } else {
    finalPrice = basePrice;
  }
  
  // Redondear a 2 decimales para evitar problemas con números flotantes.
  return Math.round(finalPrice * 100) / 100;
}

/**
 * Decora un objeto de producto con los campos `warehousePrice` y `publicPrice` formateados.
 * Es una función asíncrona porque depende de `getPricingRules`.
 * @param {object} product - El objeto de producto de Sequelize.
 * @returns {Promise<object>} El producto decorado.
 */
async function decorateWithPrices(product) {
  const productJSON = product.toJSON ? product.toJSON() : product;
  const basePriceString = productJSON.price?.Precio || productJSON.price?.['Precio 1'] || '0';
  const basePriceNum = parseCOPString(basePriceString);
  
  if (isNaN(basePriceNum)) {
    return { ...productJSON, warehousePrice: 'N/A', publicPrice: 'N/A' };
  }

  const warehousePriceFormatted = formatCOP(basePriceNum);
  
  const publicPriceNum = await calculatePublicPrice(basePriceNum, productJSON.warehouse);
  const publicPriceFormatted = formatCOP(publicPriceNum);

  return { 
    ...productJSON, 
    warehousePrice: warehousePriceFormatted, 
    publicPrice: publicPriceFormatted 
  };
}

module.exports = {
  decorateWithPrices,
  clearPricingRulesCache,
};

SELECT 
    id,
    reference,
    title,
    description,
    price,
    variations,
    warehouse,
    image_count,
    image_files,
FROM "Products" 
WHERE reference = 'EST-REGAL' 
AND warehouse = 'Catalogos Promocionales';