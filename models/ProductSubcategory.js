const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class ProductSubcategory extends Model {}

ProductSubcategory.init({
}, {
  sequelize,
  modelName: 'ProductSubcategory',
});

module.exports = ProductSubcategory;