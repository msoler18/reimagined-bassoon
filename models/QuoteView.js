const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class QuoteView extends Model {}

QuoteView.init({
  viewed_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  ip_address: DataTypes.STRING,
  user_agent: DataTypes.STRING,
}, {
  sequelize,
  modelName: 'QuoteView',
  tableName: 'quote_views',
  timestamps: false,
});

module.exports = QuoteView;
