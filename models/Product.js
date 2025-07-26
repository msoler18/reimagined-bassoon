const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class Product extends Model {}

Product.init({
  title: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  reference: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  cleanUnitsPerPackage: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  cleanPackage: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  variations: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  price: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: null
  },
  priceUpdate: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: null
  },
  warehouse: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  warehouseUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  type: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  slug: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  image_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  image_files: { 
    type: DataTypes.JSONB,
    allowNull: true,
  },
}, {
  sequelize,
  modelName: 'Product',
  tableName: 'Products', 
  freezeTableName: true,
});

module.exports = Product;
