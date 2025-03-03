'use strict';

const slugify = require('slugify');

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const [products] = await queryInterface.sequelize.query(
      'SELECT id, title FROM "Products";'
    );

    for (const product of products) {
      const slug = slugify(product.title, {
        lower: true,
        remove: /[*+~.()'"!:@¿?]/g,
      });
      await queryInterface.sequelize.query(
        `UPDATE "Products" SET slug = '${slug}' WHERE id = ${product.id};`
      );
    }
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.query(
      'UPDATE "Products" SET slug = NULL;'
    );
  },
};
