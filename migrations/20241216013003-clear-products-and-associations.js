'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Eliminar datos de las tablas especificadas
    await queryInterface.bulkDelete('ProductCategories', null, {});
    await queryInterface.bulkDelete('ProductSubcategories', null, {});
    await queryInterface.bulkDelete('Products', null, {});
  },

  down: async (queryInterface, Sequelize) => {
    // Nota: No se pueden restaurar los datos eliminados. El down dejará las tablas vacías.
    await queryInterface.bulkDelete('ProductCategories', null, {});
    await queryInterface.bulkDelete('ProductSubcategories', null, {});
    await queryInterface.bulkDelete('Products', null, {});
  }
};
