/**
 * @file cleanProductionProducts.js
 * @description Deletes products from specified warehouses, protecting 'deal' types.
 * 
 * Usage on Heroku:
 * 1. Dry Run (shows what will be deleted):
 *    heroku run node scripts/cleanProductionProducts.js -a your-app-name -- --dry-run
 * 2. Execute Deletion (irreversible):
 *    heroku run node scripts/cleanProductionProducts.js -a your-app-name -- --force
 */
require('dotenv').config();
const { Product } = require('../models/associations');
const { Op } = require('sequelize');
const sequelize = require('../config/database');

// Lista de warehouses a eliminar. 'Catalogos promocionales' NO está en la lista.
const WAREHOUSES_TO_DELETE = ['CDO', 'Marpico', 'PromoOpcion', 'Boton Promo'];

async function cleanProducts() {
    const isDryRun = process.argv.includes('--dry-run');
    const isForce = process.argv.includes('--force');

    if (!isDryRun && !isForce) {
        console.error('\nERROR: Debes especificar un modo de ejecución.');
        console.error('Usa --dry-run para ver qué productos se eliminarían.');
        console.error('Usa --force para ejecutar la eliminación de forma permanente.\n');
        return;
    }

    try {
        await sequelize.authenticate();
        console.log('Conexión a la base de datos exitosa.');

        // Condición: En los warehouses a eliminar Y que NO sea de tipo 'deal'.
        // (type IS NULL OR type != 'deal') protege los productos que no tienen el campo 'type' definido.
        const conditions = {
            where: {
                warehouse: {
                    [Op.in]: WAREHOUSES_TO_DELETE
                },
                [Op.or]: [
                    { type: { [Op.ne]: 'deal' } },
                    { type: null }
                ]
            }
        };

        const { count } = await Product.findAndCountAll(conditions);

        if (count === 0) {
            console.log('No se encontraron productos que coincidan con los criterios. No hay nada que hacer.');
            return;
        }

        console.log(`\nSe encontraron ${count} productos para eliminar.`);
        
        if (isDryRun) {
            console.log('--- MODO DRY RUN ---');
            console.log('No se eliminará nada. Para eliminar, ejecuta el comando con la bandera --force.');
            const products = await Product.findAll({ ...conditions, limit: 20, attributes: ['id', 'title', 'reference', 'warehouse', 'type'] });
            console.log('Ejemplo de productos que serían eliminados:');
            console.table(products.map(p => p.toJSON()));
        } else if (isForce) {
            console.warn('\n!!! ATENCIÓN: ESTÁS EN MODO --force !!!');
            console.warn(`Se eliminarán permanentemente ${count} productos en 5 segundos.`);
            await new Promise(resolve => setTimeout(resolve, 5000));

            const numDeleted = await Product.destroy(conditions);
            console.log(`\n¡ÉXITO! Se eliminaron ${numDeleted} productos.`);
        }

    } catch (error) {
        console.error('\nOcurrió un error:', error);
    } finally {
        await sequelize.close();
        console.log('Conexión a la base de datos cerrada.');
    }
}

cleanProducts();