const formatCurrency = (amount, locale = 'es-CO', currency = 'COP') => {
  const numericAmount = Number(amount); // Asegura que sea un número
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0, 
    maximumFractionDigits: 0  
  }).format(numericAmount);
};

module.exports = formatCurrency;
