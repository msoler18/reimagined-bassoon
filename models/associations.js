const sequelize = require('../config/database');
const Product = require('./Product');
const Category = require('./Category');
const Subcategory = require('./Subcategory');
const ProductCategory = require('./ProductCategory');
const ProductSubcategory = require('./ProductSubcategory');
const CategoryMapping = require('./CategoryMapping');
const Customer = require('./Customer');
const Quote = require('./Quote');
const QuoteItem = require('./QuoteItem');
const QuoteHistory = require('./QuoteHistory');
const QuoteView = require('./QuoteView');
const AdminUser = require('./AdminUser');

Category.belongsToMany(Product, { through: ProductCategory });
Product.belongsToMany(Category, { through: ProductCategory });

Subcategory.belongsTo(Category, { foreignKey: 'categoryId', onDelete: 'CASCADE' });
Category.hasMany(Subcategory, { foreignKey: 'categoryId', onDelete: 'CASCADE', as: 'subcategories' });

Subcategory.belongsToMany(Product, { through: ProductSubcategory });
Product.belongsToMany(Subcategory, { through: ProductSubcategory });

CategoryMapping.belongsTo(Category, { foreignKey: 'targetCategoryId' });
CategoryMapping.belongsTo(Subcategory, { foreignKey: 'targetSubcategoryId' });

Customer.hasMany(Quote, { foreignKey: 'customer_id', onDelete: 'CASCADE' });
Quote.belongsTo(Customer, { foreignKey: 'customer_id' });

AdminUser.hasMany(Quote, { foreignKey: 'admin_user_id', as: 'quotes' });
Quote.belongsTo(AdminUser, { foreignKey: 'admin_user_id', as: 'adminOwner' });

Quote.belongsToMany(Product, { through: QuoteItem, foreignKey: 'quote_id' });
Product.belongsToMany(Quote, { through: QuoteItem, foreignKey: 'product_id' });

Quote.hasMany(QuoteHistory, { foreignKey: 'quote_id', onDelete: 'CASCADE' });
QuoteHistory.belongsTo(Quote, { foreignKey: 'quote_id' });

Quote.hasMany(QuoteView, { foreignKey: 'quote_id', onDelete: 'CASCADE' });
QuoteView.belongsTo(Quote, { foreignKey: 'quote_id' });

module.exports = {
  Product,
  Category,
  Subcategory,
  ProductCategory,
  ProductSubcategory,
  CategoryMapping,
  Customer,
  Quote,
  QuoteItem,
  QuoteHistory,
  QuoteView,
  AdminUser,
};
