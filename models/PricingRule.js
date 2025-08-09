const { Model, DataTypes } = require('sequelize');
const sequelize = require('../config/database');

class PricingRule extends Model {}

PricingRule.init({
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  providerName: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    comment: 'Nombre del proveedor, ej: Marpico, PromoOpcion, CDO, Boton Promo'
  },
  operation: {
    type: DataTypes.ENUM('add', 'subtract'),
    allowNull: false,
    comment: 'Si el porcentaje se suma o se resta'
  },
  percentage: {
    type: DataTypes.FLOAT,
    allowNull: false,
    comment: 'El porcentaje a aplicar, ej: 0.25 para 25%'
  },
  isEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    allowNull: false
  }
}, {
  sequelize,
  modelName: 'PricingRule',
  tableName: 'pricing_rules',
  timestamps: true
});

module.exports = PricingRule;