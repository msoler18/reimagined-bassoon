'use strict';

module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.addColumn('quote_items', 'created_at', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('NOW()'),
    });
    await queryInterface.addColumn('quote_items', 'updated_at', {
      type: Sequelize.DATE,
      allowNull: false,
      defaultValue: Sequelize.literal('NOW()'),
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeColumn('quote_items', 'updated_at');
    await queryInterface.removeColumn('quote_items', 'created_at');
  }
};
