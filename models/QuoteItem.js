const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class QuoteItem extends Model {}

QuoteItem.init({
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  variation: DataTypes.JSONB,
}, {
  sequelize,
  modelName: 'QuoteItem',
  tableName: 'quote_items',
  timestamps: true,
  underscored: true,     
});

module.exports = QuoteItem;
