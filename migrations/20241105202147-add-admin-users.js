'use strict';
const bcrypt = require('bcrypt');

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.bulkInsert('admin_users', [
      {
        email: 'juanr@en-stock.com',
        password: await bcrypt.hash('Lyvj1BS64SDjYpWNZecaq3P', 10), 
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        email: 'ventas1@en-stock.com',
        password: await bcrypt.hash('R6mkaNCqbTR120Nju2gA4rT', 10),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        email: 'ventas2@en-stock.com',
        password: await bcrypt.hash('X6CNwg92g12wiDBcqRgJfsc', 10),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        email: 'ventas3@en-stock.com',
        password: await bcrypt.hash('7Bqqfuy83BLpiSwl8zKux4n', 10),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        email: 'carmenza@en-stock.com',
        password: await bcrypt.hash('qfbHPuIG8BD9wSn2t21zfOB', 10),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], {});
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('admin_users', null, {});
  }
};
