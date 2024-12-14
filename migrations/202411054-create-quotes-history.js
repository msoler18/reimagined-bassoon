'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('quotes_history', {
      id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      quote_id: {
        type: Sequelize.INTEGER,
        references: { model: 'quotes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      previous_status: Sequelize.STRING,
      new_status: Sequelize.STRING,
      changed_at: Sequelize.DATE,
      changed_by: Sequelize.STRING,
    });
  },
  down: async (queryInterface) => {
    await queryInterface.dropTable('quotes_history');
  },
};
