/**
 * Array utility functions for the application
 * @author msoler18
 */

/**
 * Shuffle array using Fisher-Yates algorithm
 * Creates a new shuffled array without modifying the original
 * @param {Array} array - Array to shuffle
 * @returns {Array} New shuffled array
 */
const shuffleArray = (array) => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

/**
 * Split array into chunks of specified size
 * @param {Array} array - Array to chunk
 * @param {number} size - Chunk size
 * @returns {Array} Array of chunks
 */
const chunkArray = (array, size) => {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
};

/**
 * Remove duplicates from array based on a key
 * @param {Array} array - Array to deduplicate
 * @param {string} key - Key to check for duplicates
 * @returns {Array} Array without duplicates
 */
const removeDuplicatesByKey = (array, key) => {
  const seen = new Set();
  return array.filter(item => {
    const value = item[key];
    if (seen.has(value)) {
      return false;
    }
    seen.add(value);
    return true;
  });
};

module.exports = {
  shuffleArray,
  chunkArray,
  removeDuplicatesByKey
};