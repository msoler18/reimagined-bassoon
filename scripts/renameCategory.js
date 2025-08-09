/**
 * @file renameCategory.js
 * @description Renames a specific category in the database.
 * 
 * Usage on Heroku:
 * heroku run node scripts/renameCategory.js "Nombre Actual" "Nombre Nuevo" -a your-app-name
 */
require('dotenv').config();
const { Category } = require('../models/associations');
const sequelize = require('../config/database');

async function renameCategory() {
    const oldName = process.argv[2];
    const newName = process.argv[3];

    if (!oldName || !newName) {
        console.error('\nERROR: Debes proporcionar el nombre actual y el nombre nuevo.');
        console.error('Uso: node scripts/renameCategory.js "Nombre Actual" "Nombre Nuevo"\n');
        return;
    }

    try {
        await sequelize.authenticate();
        console.log('Conexión a la base de datos exitosa.');

        const category = await Category.findOne({ where: { name: oldName } });

        if (!category) {
            console.error(`Error: No se encontró ninguna categoría con el nombre "${oldName}".`);
            return;
        }

        console.log(`Cambiando nombre de la categoría de "${oldName}" a "${newName}"...`);
        category.name = newName;
        await category.save();

        console.log('\n¡ÉXITO! La categoría ha sido renombrada.');

    } catch (error) {
        console.error('\nOcurrió un error:', error);
    } finally {
        await sequelize.close();
        console.log('Conexión a la base de datos cerrada.');
    }
}

renameCategory();