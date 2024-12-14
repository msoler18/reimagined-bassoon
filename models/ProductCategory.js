const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class ProductCategory extends Model {}

ProductCategory.init({
}, {
  sequelize,
  modelName: 'ProductCategory',
});

module.exports = ProductCategory;