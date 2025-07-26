/**
 * @file getPromoopcionCategories.js (FINAL VERSION)
 * @description A one-time script to fetch all unique category and subcategory strings 
 * from the PromoOpcion API and generate a base JSON file for manual mapping.
 */
require('dotenv').config();
const axios = require('axios');
const fs =require('fs');
const path = require('path');

const MAPPING_FILE_PATH = path.join(__dirname, '../sync/mappings/promoopcion_category_map.json');
const API_URL = 'https://promocionalesenlinea.net/api/all-products';

async function fetchAndGenerateMapping() {
    const { PROMOOPCION_USER, PROMOOPCION_PASSWORD } = process.env;

    if (!PROMOOPCION_USER || !PROMOOPCION_PASSWORD) {
        console.error('Error: PROMOOPCION_USER and PROMOOPCION_PASSWORD must be set in your .env file.');
        return;
    }

    console.log('Fetching products from PromoOpcion API...');

    try {
        const response = await axios.post(API_URL, {
            user: PROMOOPCION_USER,
            password: PROMOOPCION_PASSWORD
        }, {
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
            timeout: 60000 
        });
        
        // --- LA CORRECCIÓN DEFINITIVA ---
        // La clave correcta es "respusta" según la salida de depuración.
        const products = response.data.respusta;

        if (!Array.isArray(products)) {
            console.error('Error: The key "respusta" in the API response is not an array.');
            console.error('Received data:', JSON.stringify(response.data, null, 2));
            return;
        }

        const uniqueCategories = new Set();
        
        products.forEach(product => {
            if (product.categorias) {
                const cleanedCategory = product.categorias.replace(/,\s*$/, '').trim();
                if (cleanedCategory) uniqueCategories.add(cleanedCategory);
            }
            if (product.subCategorias) {
                const cleanedSubCategory = product.subCategorias.replace(/,\s*$/, '').trim();
                if (cleanedSubCategory) uniqueCategories.add(cleanedSubCategory);
            }
        });

        console.log(`Found ${uniqueCategories.size} unique category/subcategory strings.`);

        const mappingObject = {};
        const sortedCategories = [...uniqueCategories].sort();

        sortedCategories.forEach(categoryName => {
            mappingObject[categoryName] = {
                "targetCategory": "",    
                "targetSubcategory": ""  
            };
        });
        
        const dir = path.dirname(MAPPING_FILE_PATH);
        fs.mkdirSync(dir, { recursive: true });

        fs.writeFileSync(MAPPING_FILE_PATH, JSON.stringify(mappingObject, null, 2));

        console.log(`\nSUCCESS!`);
        console.log(`Base mapping file created at: ${MAPPING_FILE_PATH}`);
        console.log(`\nPlease edit this file to map each PromoOpcion category to your system.`);

    } catch (error) {
        if (error.response) {
            console.error(`API Error: Status ${error.response.status}`);
            console.error('Response Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Failed to fetch data from PromoOpcion API:', error.message);
        }
    }
}

fetchAndGenerateMapping();