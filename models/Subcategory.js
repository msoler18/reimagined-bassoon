const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class Subcategory extends Model {}

Subcategory.init({
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  slug: {
    type: DataTypes.STRING,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'Subcategory',
});

module.exports = Subcategory;
