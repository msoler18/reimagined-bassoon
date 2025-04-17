// config/config.js
require('dotenv').config();

module.exports = {
  catalogosScrapingUrl: process.env.CATALOGOS_SCRAPING_URL,
  catalogosCategories:  process.env.CATALOGOS_CATEGORIES_URL,

  development: {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host:     process.env.DB_HOST,
    dialect:  process.env.DB_DIALECT,
  },
  test: {
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host:     process.env.DB_HOST,
    dialect:  process.env.DB_DIALECT,
  },
  production: {
    use_env_variable: 'DATABASE_URL',
    dialect: 'postgres',
    dialectOptions: {
      ssl: {                        
        require: true,
        rejectUnauthorized: false,
      },
    },
  },
};
