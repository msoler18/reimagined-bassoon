'use strict';

const bcrypt = require('bcrypt');
const SALT_ROUNDS = 10;

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.bulkInsert('admin_users', [
      {
        user: 'juanr',
        name: 'juanr',
        phone: null,
        email: 'juanr@en-stock.com',
        password: bcrypt.hashSync('r[04}Rwp8z~d(>4xbIK(3', SALT_ROUNDS),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        user: 'ventas1',
        name: 'ventas1',
        phone: null,
        email: 'ventas1@en-stock.com',
        password: bcrypt.hashSync('vP99rM2By8TTlT6nELwr', SALT_ROUNDS),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        user: 'ventas2',
        name: 'ventas2',
        phone: null,
        email: 'ventas2@en-stock.com',
        password: bcrypt.hashSync('wx2v1FS7rrnIoBEMUzQntdF', SALT_ROUNDS),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        user: 'ventas3',
        name: 'ventas3',
        phone: null,
        email: 'ventas3@en-stock.com',
        password: bcrypt.hashSync('H6bxINC0P4xhDtT', SALT_ROUNDS),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        user: 'ventas4',
        name: 'ventas4',
        phone: null,
        email: 'carmenza@en-stock.com',
        password: bcrypt.hashSync('VsNsDzU5xzFe6rm356pGUNPV', SALT_ROUNDS),
        role: 'admin',
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    ], {});
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.bulkDelete('admin_users', {
      email: [
        'juanr@en-stock.com',
        'ventas1@en-stock.com',
        'ventas2@en-stock.com',
        'ventas3@en-stock.com',
        'carmenza@en-stock.com'
      ]
    }, {});
  }
};
