const parseNumber = (str = '') =>
  parseInt(String(str).replace(/[^\d-]/g, ''), 10) || 0;

const calcByObject = (obj) =>
  Object.values(obj).reduce((acc, v) => acc + parseNumber(v), 0);

const calcByArray = (arr) =>
  arr.reduce(
    (acc, item) =>
      acc +
      parseNumber(item['Disponibles en inventario'] || item['Celta'] || 0),
    0
  );

module.exports = (product) => {
  if (!product || !product.variations) return 0;
  if (Array.isArray(product.variations)) return calcByArray(product.variations);
  if (typeof product.variations === 'object') return calcByObject(product.variations);
  return 0;
};
