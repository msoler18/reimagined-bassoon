const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class Quote extends Model {}

Quote.init({
  customer_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'customers',
      key: 'id',
    },
  },
  admin_user_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'admin_users',
      key: 'id',
    },
  },
  budget: DataTypes.STRING,
  note: DataTypes.TEXT,
  status: DataTypes.STRING,
  file_path: DataTypes.STRING,
  last_viewed_at: DataTypes.DATE,
  reminder_sent_at: DataTypes.DATE,
}, {
  sequelize,
  modelName: 'Quote',
  tableName: 'quotes',
  timestamps: true,
});

module.exports = Quote;
