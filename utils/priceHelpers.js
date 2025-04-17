/**
 * priceHelpers.js
 * ---------------------------------------------------
 * Convert and format prices (COP).
 *  - parseCOPString("$5.070") → 5070
 *  - formatCOP(5070)          → "$5.070"
 */
const parseCOPString = (str = '') =>
  parseFloat(str.replace(/[^\d]/g, '')) || NaN;

const formatCOP = (num) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(num);

module.exports = { parseCOPString, formatCOP };
