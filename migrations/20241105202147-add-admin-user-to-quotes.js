module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('quotes', 'admin_user_id', {
      type: Sequelize.INTEGER,
      allowNull: true, // Define si este campo puede o no ser nulo
      references: {
        model: 'admin_users', // Nombre de la tabla que referencia
        key: 'id', // Clave primaria en la tabla `admin_users`
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('quotes', 'admin_user_id');
  },
};
