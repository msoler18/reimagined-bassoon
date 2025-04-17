'use strict';
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('Products', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      title: { type: Sequelize.STRING, allowNull: false, unique: true },
      reference: { type: Sequelize.STRING, allowNull: false, unique: true },
      description: { type: Sequelize.TEXT },
      cleanUnitsPerPackage: { type: Sequelize.STRING },
      cleanPackage: { type: Sequelize.JSONB },
      variations: { type: Sequelize.JSONB },
      price: { type: Sequelize.JSONB, defaultValue: null },
      priceUpdate: { type: Sequelize.JSONB, defaultValue: null },
      warehouse: { type: Sequelize.STRING },
      warehouseUrl: { type: Sequelize.STRING },
      slug: { type: Sequelize.STRING },
      image_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
    });
  },
  down: async (queryInterface) => {
    await queryInterface.dropTable('Products');
  },
};