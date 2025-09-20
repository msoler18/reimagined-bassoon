const searchSynonyms = require('./searchSynonyms.json');
const { Op } = require('sequelize');

/**
 * Synonym utility functions for product search enhancement
 * @author msoler18
 */

/**
 * Get all synonyms for a given term
 * @param {string} term - Term to find synonyms for
 * @returns {Array} Array of synonyms including the original term
 */
const getSynonyms = (term) => {
  const normalizedTerm = term.toLowerCase().trim();
  
  if (searchSynonyms[normalizedTerm]) {
    return [normalizedTerm, ...searchSynonyms[normalizedTerm]];
  }
  
  for (const [category, categorySynonyms] of Object.entries(searchSynonyms)) {
    if (categorySynonyms.includes(normalizedTerm)) {
      return [normalizedTerm, category, ...categorySynonyms];
    }
  }
  
  return [normalizedTerm];
};

/**
 * Expand search terms with synonyms
 * @param {string} searchQuery - Original search query
 * @returns {Array} Array of expanded search terms
 */
const expandSearchTerms = (searchQuery) => {
  const terms = searchQuery.toLowerCase().trim().split(/\s+/);
  const expandedTerms = new Set();
  
  terms.forEach(term => {
    const synonyms = getSynonyms(term);
    synonyms.forEach(synonym => {
      expandedTerms.add(synonym);
    });
  });
  
  return Array.from(expandedTerms);
};

/**
 * Build Sequelize search conditions with synonyms
 * @param {string} searchQuery - Original search query
 * @returns {Object} Sequelize where conditions
 */
const buildSynonymSearchConditions = (searchQuery) => {
  const expandedTerms = expandSearchTerms(searchQuery);
  
  return {
    [Op.or]: expandedTerms.map(term => [
      { title: { [Op.iLike]: `%${term}%` } },
      { reference: { [Op.iLike]: `%${term}%` } },
      { description: { [Op.iLike]: `%${term}%` } }
    ]).flat()
  };
};

/**
 * Get all available synonym categories
 * @returns {Array} Array of category names
 */
const getSynonymCategories = () => {
  return Object.keys(searchSynonyms);
};

/**
 * Get synonyms for a specific category
 * @param {string} category - Category name
 * @returns {Array} Array of synonyms for the category
 */
const getCategorySynonyms = (category) => {
  return searchSynonyms[category] || [];
};

module.exports = {
  getSynonyms,
  expandSearchTerms,
  buildSynonymSearchConditions,
  getSynonymCategories,
  getCategorySynonyms
};