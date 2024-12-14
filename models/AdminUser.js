const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class AdminUser extends Model {}

AdminUser.init({
  user: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  phone: DataTypes.STRING,
  email: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false,
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  role: {
    type: DataTypes.STRING,
    defaultValue: 'admin',
  },
}, {
  sequelize,
  modelName: 'AdminUser',
  tableName: 'admin_users',
  timestamps: true,
});

module.exports = AdminUser;
