'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Agregar columna 'price' (tipo JSONB) a la tabla "Products"
    await queryInterface.addColumn('Products', 'price', {
      type: Sequelize.JSONB,
      allowNull: true,
      defaultValue: null
    });

    // Agregar columna 'priceUpdate' (tipo JSONB) a la tabla "Products"
    await queryInterface.addColumn('Products', 'priceUpdate', {
      type: Sequelize.JSONB,
      allowNull: true,
      defaultValue: null
    });
  },

  down: async (queryInterface, Sequelize) => {
    // Eliminar la columna 'price' en caso de rollback
    await queryInterface.removeColumn('Products', 'price');
    // Eliminar la columna 'priceUpdate' en caso de rollback
    await queryInterface.removeColumn('Products', 'priceUpdate');
  }
};
