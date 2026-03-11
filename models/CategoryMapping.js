const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class CategoryMapping extends Model {}

CategoryMapping.init({
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  provider: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'cdo, marpico, shopify, promoopcion, catalogos',
  },
  providerCategoryKey: {
    type: DataTypes.STRING,
    allowNull: false,
    comment: 'Nombre de categoría tal como viene de la bodega',
  },
  targetCategoryId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'FK Categories.id; null = visto en sync pero aún no mapeado',
  },
  targetSubcategoryId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: 'FK Subcategories.id',
  },
}, {
  sequelize,
  modelName: 'CategoryMapping',
  tableName: 'category_mappings',
  timestamps: true,
  indexes: [{ unique: true, fields: ['provider', 'providerCategoryKey'] }],
});

module.exports = CategoryMapping;
