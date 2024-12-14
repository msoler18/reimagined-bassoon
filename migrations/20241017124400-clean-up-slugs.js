'use strict';
const slugify = require('slugify');

module.exports = {
  up: async (queryInterface) => {
    // Limpieza de slugs de Categories
    const categories = await queryInterface.sequelize.query(
      'SELECT id, name FROM "Categories";',
      { type: queryInterface.sequelize.QueryTypes.SELECT }
    );

    const categoryUpdates = categories.map(category => {
      const cleanedSlug = slugify(category.name, {
        lower: true,            // Convierte a minúsculas
        strict: true,           // Elimina caracteres especiales, pero mantiene letras acentuadas
        locale: 'es'            // Usa reglas de idioma español para la normalización
      });

      return queryInterface.sequelize.query(
        `UPDATE "Categories" SET "slug" = :slug WHERE id = :id;`,
        { replacements: { slug: cleanedSlug, id: category.id } }
      );
    });

    // Limpieza de slugs de Subcategories
    const subcategories = await queryInterface.sequelize.query(
      'SELECT id, name FROM "Subcategories";',
      { type: queryInterface.sequelize.QueryTypes.SELECT }
    );

    const subcategoryUpdates = subcategories.map(subcategory => {
      const cleanedSlug = slugify(subcategory.name, {
        lower: true,            
        strict: true,
        locale: 'es'
      });

      return queryInterface.sequelize.query(
        `UPDATE "Subcategories" SET "slug" = :slug WHERE id = :id;`,
        { replacements: { slug: cleanedSlug, id: subcategory.id } }
      );
    });

    // Ejecutar las actualizaciones de slugs
    await Promise.all([...categoryUpdates, ...subcategoryUpdates]);
  },

  down: async () => {
    // No se realiza rollback para mantener la limpieza de slugs
  }
};
