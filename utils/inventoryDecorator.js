const calcInventory = require('./inventoryCalculator');

/**
 * Añade siempre inventoryTotal a la respuesta.
 * (No depende de autenticación.)
 */
const decorateWithInventory = (product) => {
  const total = calcInventory(product);
  product.setDataValue('inventoryTotal', total);
  return product;
};

module.exports = decorateWithInventory;
