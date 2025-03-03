const path = require('path');
const fs = require('fs');

// 1. Cargamos el archivo synonyms.json
const synonymsPath = path.join(__dirname, 'synonyms.json');
let synonymsData = {};

try {
  const rawData = fs.readFileSync(synonymsPath, 'utf8');
  synonymsData = JSON.parse(rawData);
} catch (error) {
  console.error('Error loading synonyms.json:', error);
  synonymsData = {};
}

/**
 * Devuelve un elemento aleatorio de un array.
 * @param {Array} arr 
 * @returns {string}
 */
function getRandomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Si la palabra original empieza con mayúscula,
 * capitaliza la primera letra del replacement.
 * 
 * @param {string} originalWord 
 * @param {string} replacement 
 * @returns {string}
 */
function preserveCapitalization(originalWord, replacement) {
  if (originalWord.length > 0 && originalWord[0] === originalWord[0].toUpperCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Reemplaza cada palabra del título con un sinónimo (si existe).
 * 
 * @param {string} originalTitle 
 * @returns {string}
 */
function transformTitleWords(originalTitle) {
  const words = originalTitle.split(' ');

  const transformed = words.map(word => {
    // Eliminamos signos de puntuación para comparación
    const cleanWord = word.replace(/[^\wáéíóúñüÁÉÍÓÚÑÜ]/g, '').toLowerCase();

    // Si existe en el JSON y tiene al menos un sinónimo
    if (synonymsData[cleanWord] && synonymsData[cleanWord].length > 0) {
      const randomSyn = getRandomElement(synonymsData[cleanWord]);
      return preserveCapitalization(word, randomSyn);
    }

    return word;
  });

  return transformed.join(' ');
}

/**
 * Crea un nuevo título combinando parte del título transformado
 * y un sinónimo derivado de la categoría principal.
 * 
 * @param {string} originalTitle - El título "base" del producto
 * @param {string} categoryName - El nombre de la categoría (por ej. "ANTIESTRES")
 * @returns {string}
 */
function transformTitleWithCategory(originalTitle, categoryName) {
  // 1. Reemplazamos palabras del título si existen sinónimos
  let transformedTitle = transformTitleWords(originalTitle);

  // 2. Buscamos la categoría en minúsculas (tu JSON puede tener la clave en minúsculas).
  const cleanCategory = categoryName.toLowerCase().trim();

  // 3. Ver si synonymsData tiene sinónimos para esa categoría
  if (synonymsData[cleanCategory] && synonymsData[cleanCategory].length > 0) {
    // Agregamos, por ejemplo, un sinónimo aleatorio de la categoría al final (o al inicio).
    const randomCategorySyn = getRandomElement(synonymsData[cleanCategory]);
    transformedTitle += ` - ${randomCategorySyn}`;
  } else {
    // Si no hay sinónimos para esa categoría, no pasa nada especial
  }

  return transformedTitle;
}

module.exports = {
  transformTitleWithCategory
};
