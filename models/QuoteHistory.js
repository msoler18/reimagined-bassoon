const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class QuoteHistory extends Model {}

QuoteHistory.init({
  previous_status: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  new_status: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  changed_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
  },
  changed_by: {
    type: DataTypes.STRING,
    allowNull: false,
  },
}, {
  sequelize,
  modelName: 'QuoteHistory',
  tableName: 'quotes_history',
  timestamps: false,
});

module.exports = QuoteHistory;
