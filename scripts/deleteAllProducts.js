/**
 * @file deleteAllProducts.js
 * @description Deletes ALL products from the database. This is a highly destructive operation.
 * 
 * To use on Heroku, you MUST use the confirmation flag:
 * heroku run node scripts/deleteAllProducts.js -a your-app-name -- --confirm-delete-all
 */
require('dotenv').config();
const { Product } = require('../models/associations');
const sequelize = require('../config/database');

async function deleteAllProducts() {
    // Mecanismo de seguridad #1: Requiere una bandera explícita para ejecutarse.
    if (!process.argv.includes('--confirm-delete-all')) {
        console.error('\nERROR: Esta es una operación altamente destructiva.');
        console.error('Para confirmar que deseas eliminar TODOS los productos, debes ejecutar el script');
        console.error('con la bandera --confirm-delete-all\n');
        return;
    }

    try {
        // Mecanismo de seguridad #2: Advertencia y temporizador.
        console.warn('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
        console.warn('!!! ATENCIÓN: OPERACIÓN DESTRUCTIVA INMINENTE !!!');
        console.warn('!!! Vas a eliminar TODOS los productos de la BD !!!');
        console.warn('!!! Esta acción es PERMANENTE e IRREVERSIBLE. !!!');
        console.warn('!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!');
        console.log('\nEl proceso comenzará en 5 segundos. Presiona Ctrl+C para cancelar.');
        await new Promise(resolve => setTimeout(resolve, 5000));

        await sequelize.authenticate();
        console.log('\nConexión a la base de datos exitosa.');

        const count = await Product.count();
        if (count === 0) {
            console.log('No se encontraron productos en la base de datos. No hay nada que eliminar.');
            return;
        }

        console.log(`Se encontraron ${count} productos. Procediendo con la eliminación masiva...`);

        // Usar truncate es la forma más rápida y eficiente de vaciar una tabla.
        // También reinicia el contador de IDs.
        await Product.destroy({
            truncate: true,
            cascade: true // Si tienes relaciones, esto ayuda a limpiar tablas asociadas.
        });

        console.log(`\n¡ÉXITO! Se eliminaron ${count} productos y la tabla ha sido vaciada.`);

    } catch (error) {
        console.error('\nOcurrió un error durante el proceso de eliminación:', error);
    } finally {
        await sequelize.close();
        console.log('Conexión a la base de datos cerrada.');
    }
}

deleteAllProducts();