/**
 * @file priceHelpers.js
 * @description Robust helper functions to convert and format prices (COP).
 */

/**
 * Parses a currency string (e.g., "$5.070") or a number into a clean number.
 * This function is now robust and can handle both string and number inputs.
 * @param {string|number|null|undefined} value - The value to parse.
 * @returns {number} The parsed number, or NaN if invalid.
 */
const parseCOPString = (value) => {
  // If it's already a number, just return it.
  if (typeof value === 'number') {
    return value;
  }
  // If it's a string, clean and parse it.
  if (typeof value === 'string') {
    return parseFloat(value.replace(/[^\d.-]/g, '')) || NaN;
  }
  // For any other type (null, undefined, etc.), return NaN.
  return NaN;
};

const formatCOP = (num) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(num);

module.exports = { parseCOPString, formatCOP };