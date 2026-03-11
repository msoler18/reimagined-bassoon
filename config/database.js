require('dotenv').config();
const { Sequelize } = require('sequelize');

const isProduction = process.env.NODE_ENV === 'production';

// Heroku (y otros PaaS) inyectan DATABASE_URL; usarla en producción si existe
const useDatabaseUrl = isProduction && process.env.DATABASE_URL;

const sequelize = useDatabaseUrl
  ? new Sequelize(process.env.DATABASE_URL, {
      dialect: 'postgres',
      dialectOptions: {
        ssl: { require: true, rejectUnauthorized: false },
      },
      logging: false,
    })
  : new Sequelize(
      process.env.DB_NAME,
      process.env.DB_USER,
      process.env.DB_PASSWORD,
      {
        host: process.env.DB_HOST,
        dialect: process.env.DB_DIALECT,
        dialectOptions: isProduction
          ? {
              ssl: { require: true, rejectUnauthorized: false },
            }
          : {},
        logging: isProduction ? false : console.log,
      }
    );

module.exports = sequelize;
