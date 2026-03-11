'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('category_mappings', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      provider: { type: Sequelize.STRING, allowNull: false },
      providerCategoryKey: { type: Sequelize.STRING, allowNull: false },
      targetCategoryId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'Categories', key: 'id' },
        onDelete: 'RESTRICT',
        onUpdate: 'CASCADE',
      },
      targetSubcategoryId: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'Subcategories', key: 'id' },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE',
      },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
    });
    await queryInterface.addIndex('category_mappings', ['provider', 'providerCategoryKey'], { unique: true });
  },
  down: async (queryInterface) => {
    await queryInterface.dropTable('category_mappings');
  },
};
