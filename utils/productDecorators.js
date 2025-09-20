/**
 * Product decorator utility functions
 * @author msoler18
 */

/**
 * Add "NEW" badge to products created within the last 60 days
 * @param {Object} product - Product object
 * @returns {Object} Product with isNew flag
 */
const addNewBadge = (product) => {
  const productJSON = product.toJSON ? product.toJSON() : product;

  const createdAt = new Date(productJSON.createdAt);
  const now = new Date();
  const daysDifference = Math.floor((now - createdAt) / (1000 * 60 * 60 * 24));
  
  return {
    ...productJSON,
    isNew: daysDifference <= 60
  };
};

/**
 * Add discount badge for products with special pricing
 * @param {Object} product - Product object
 * @returns {Object} Product with discount information
 */
const addDiscountBadge = (product) => {
  const productJSON = product.toJSON ? product.toJSON() : product;
  
  const hasDiscount = productJSON.type === 'deal' || 
                     (productJSON.price && productJSON.priceUpdate && 
                      productJSON.price.Precio !== productJSON.priceUpdate.Precio);
  
  return {
    ...productJSON,
    hasDiscount
  };
};

/**
 * Add stock status badge
 * @param {Object} product - Product object
 * @returns {Object} Product with stock status
 */
const addStockBadge = (product) => {
  const productJSON = product.toJSON ? product.toJSON() : product;
  
  const isLowStock = productJSON.warehouse === 'En-stock' && 
                    productJSON.cleanUnitsPerPackage && 
                    parseInt(productJSON.cleanUnitsPerPackage) < 10;
  
  return {
    ...productJSON,
    isLowStock
  };
};

/**
 * Apply all product decorators
 * @param {Object} product - Product object
 * @returns {Object} Product with all decorations applied
 */
const applyAllDecorators = (product) => {
  let decoratedProduct = addNewBadge(product);
  decoratedProduct = addDiscountBadge(decoratedProduct);
  decoratedProduct = addStockBadge(decoratedProduct);
  
  return decoratedProduct;
};

module.exports = {
  addNewBadge,
  addDiscountBadge,
  addStockBadge,
  applyAllDecorators
};