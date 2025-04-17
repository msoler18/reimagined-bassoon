/**
 * promoOpcionDecorator
 * ------------------------------------------------------------------
 * - Convierte claves rgb(...) en nombres de color legibles.
 * - Filtra claves que empiezan por "url(" (texturas).
 * - Sobrescribe `product.variations` in‑place.
 */
const rgbToName = require('./rgbToName');

module.exports = function decoratePromoOpcion(product) {
  if (product.warehouse !== 'PromoOpcion' || !product.variations) return product;

  const original = product.variations;
  const normalized = {};

  Object.entries(original).forEach(([key, value]) => {
    if (key.startsWith('url(')) return;             // ① descarta texturas
    if (key.startsWith('rgb')) {                    // ② mapea rgb→nombre
      const name = rgbToName(key);
      if (name) {
        normalized[name] = value;
      }
    } else {
      normalized[key] = value;                      // ③ mantiene otros
    }
  });

  product.setDataValue('variations', normalized);
  return product;
};
