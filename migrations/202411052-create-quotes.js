'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('quotes', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      customer_id: {
        type: Sequelize.INTEGER,
        references: { model: 'customers', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      budget: Sequelize.DECIMAL,
      note: Sequelize.TEXT,
      status: {
        type: Sequelize.STRING,
        defaultValue: 'pending',
      },
      created_at: Sequelize.DATE,
      updated_at: Sequelize.DATE,
      file_path: Sequelize.STRING,
      last_viewed_at: Sequelize.DATE,
      reminder_sent_at: Sequelize.DATE,
    });
  },
  down: async (queryInterface) => {
    await queryInterface.dropTable('quotes');
  },
};
