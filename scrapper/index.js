const sequelize = require('../config/database');
const { Product, Category, Subcategory, ProductCategory, ProductSubcategory } = require('../models/associations');

sequelize.sync({ alter: true })
  .then(() => console.log('Database Synced'))
  .catch((error) => console.log('Error Syncing database:', error));

  const { scrapePromoOpcionManualLogin } = require('./promopcionDirectScraperPricesService');
  scrapePromoOpcionManualLogin();
// const { scrapeCategories } = require('./categoriesCreation');
// // scrapeCategories() 