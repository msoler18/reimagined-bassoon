/**
 * @file getMarpicoCategories.js
 * @description A one-time script to fetch all unique category strings from the Marpico API
 * and generate a base JSON file for manual mapping.
 */
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const MAPPING_FILE_PATH = path.join(__dirname, '../sync/mappings/marpico_category_map.json');

async function fetchAndGenerateMapping() {
    console.log('Fetching products from Marpico API to extract categories...');

    if (!process.env.MARPICO_AUTH_TOKEN) {
        console.error('Error: MARPICO_AUTH_TOKEN is not defined in your .env file.');
        return;
    }

    try {
        const response = await axios.get('https://apipromocionales.marpico.co/api/inventarios/materialesAPI', {
            headers: { 
                // The API documentation specifies this exact format
                'Authorization': `Api-Key "${process.env.MARPICO_AUTH_TOKEN}"` 
            }
        });

        if (!Array.isArray(response.data)) {
            console.error('Error: API response was not an array.');
            return;
        }

        const uniqueCategories = new Set();
        response.data.forEach(product => {
            // Marpico has up to 3 subcategories per product
            if (product.subcategoria_1 && product.subcategoria_1.nombre) {
                uniqueCategories.add(product.subcategoria_1.nombre.trim());
            }
            if (product.subcategoria_2 && product.subcategoria_2.nombre) {
                uniqueCategories.add(product.subcategoria_2.nombre.trim());
            }
            if (product.subcategoria_3 && product.subcategoria_3.nombre) {
                uniqueCategories.add(product.subcategoria_3.nombre.trim());
            }
        });

        console.log(`Found ${uniqueCategories.size} unique category strings.`);

        const mappingObject = {};
        uniqueCategories.forEach(categoryName => {
            mappingObject[categoryName] = {
                "targetCategory": "", // <-- TU TAREA: Mapea a tu Categoría
                "targetSubcategory": ""  // <-- TU TAREA: Mapea a tu Subcategoría (opcional)
            };
        });

        fs.mkdirSync(path.dirname(MAPPING_FILE_PATH), { recursive: true });
        fs.writeFileSync(MAPPING_FILE_PATH, JSON.stringify(mappingObject, null, 2));

        console.log(`\nSUCCESS!`);
        console.log(`Base mapping file created at: ${MAPPING_FILE_PATH}`);
        console.log(`\nPlease edit this file to map each Marpico category to your system.`);

    } catch (error) {
        const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
        console.error('Failed to fetch data from Marpico API:', errorMessage);
    }
}

fetchAndGenerateMapping();