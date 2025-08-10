// scripts/update-data-script.js

require('dotenv').config();
const { Product, Category } = require('../models/associations');
const sequelize = require('../config/database');
const { Op } = require('sequelize');

const runUpdate = async () => {
  let transaction;
  try {
    await sequelize.authenticate();
    console.log('Conexión a la base de datos exitosa.');

    transaction = await sequelize.transaction();
    console.log('Transacción iniciada.');

    // --- TAREA 1 (sin cambios) ---
    const productIdsToUpdate = [8890, 8889, 8888, 8885, 8884, 8883, 8882];
    console.log(`\nTarea 1: Actualizando ${productIdsToUpdate.length} productos a type = 'deal'...`);
    const [updateCount] = await Product.update(
      { type: 'deal' },
      { where: { id: { [Op.in]: productIdsToUpdate } }, transaction }
    );
    console.log(` -> ${updateCount} productos fueron actualizados.`);


    // --- TAREA 2 (MODIFICADA) ---
    console.log(`\nTarea 2: Renombrando categorías...`);

    // --- Cambio 1: Definimos las categorías a renombrar ---
    const categoryToRename1 = { 
      searchPattern: '%CUIDADO%PERSONAL%COVID-19%', // Patrón de búsqueda flexible
      newName: 'ARTÍCULOS CUIDADO PERSONAL' 
    };
    const categoryToRename2 = { 
      searchPattern: 'NUEVOS PRODUCTOS 2023', // Este puede ser exacto si ya funcionó
      newName: 'NUEVOS PRODUCTOS'
    };
    
    // --- Cambio 2: Lógica de actualización mejorada ---
    const renameCategory = async (catInfo) => {
      const { searchPattern, newName } = catInfo;
      const [renameCount] = await Category.update(
        { name: newName },
        {
          where: { 
            name: { [Op.like]: searchPattern } // Usamos LIKE para la búsqueda
          },
          transaction
        }
      );

      if (renameCount > 0) {
        console.log(` -> Se encontraron y renombraron ${renameCount} categorías que coinciden con "${searchPattern}" a "${newName}".`);
      } else {
        console.log(` -> Advertencia: No se encontró ninguna categoría que coincida con "${searchPattern}". No se realizaron cambios.`);
      }
    };
    
    await renameCategory(categoryToRename1);
    await renameCategory(categoryToRename2);


    // Commit y cierre (sin cambios)
    await transaction.commit();
    console.log('\n¡ÉXITO! Todos los cambios han sido guardados en la base de datos.');

  } catch (error) {
    if (transaction) {
      await transaction.rollback();
      console.error('\n¡ERROR! Se revirtieron todos los cambios debido a un error.');
    }
    console.error('Detalle del error:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('Conexión a la base de datos cerrada.');
  }
};

runUpdate();