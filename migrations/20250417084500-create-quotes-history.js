'use strict';
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('quotes_history', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true },
      quote_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'quotes', key: 'id' },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE',
      },
      previous_status: { type: Sequelize.STRING, allowNull: false },
      new_status: { type: Sequelize.STRING, allowNull: false },
      changed_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('NOW()') },
      changed_by: { type: Sequelize.STRING, allowNull: false },
    });
  },
  down: async (queryInterface) => {
    await queryInterface.dropTable('quotes_history');
  },
};