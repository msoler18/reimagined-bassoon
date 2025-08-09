require('dotenv').config();
const sequelize = require('../config/database');


require('../models/PricingRule'); 

const migrate = async () => {
  console.log('Iniciando migración de la base de datos...');
  try {
    await sequelize.sync({ alter: true });
    console.log('¡ÉXITO! La base de datos ha sido sincronizada.');
  } catch (error) {
    console.error('ERROR: No se pudo sincronizar la base de datos:', error);
    process.exit(1); 
  } finally {
    await sequelize.close();
    console.log('Conexión a la base de datos cerrada.');
  }
};

migrate();