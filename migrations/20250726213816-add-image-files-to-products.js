'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    // Añade la columna 'image_files' a la tabla 'Products'
    await queryInterface.addColumn('Products', 'image_files', {
      type: Sequelize.JSONB,
      allowNull: true,
    });
  },

  async down (queryInterface, Sequelize) {
    // Define cómo revertir la migración (eliminar la columna)
    await queryInterface.removeColumn('Products', 'image_files');
  }
};