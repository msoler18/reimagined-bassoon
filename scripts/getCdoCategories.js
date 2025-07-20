/**
 * @file getCdoCategories.js
 * @description A one-time script to fetch all unique category strings from the CDO API
 * and generate a base JSON file for manual mapping.
 */
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const MAPPING_FILE_PATH = path.join(__dirname, '../sync/mappings/cdo_category_map.json');

async function fetchAndGenerateMapping() {
    console.log('Fetching products from CDO API to extract categories...');

    try {
        const response = await axios.get('http://api.colombia.cdopromocionales.com/v1/products', {
            params: { auth_token: process.env.CDO_AUTH_TOKEN }
        });

        if (!Array.isArray(response.data)) {
            console.error('Error: API response was not an array.');
            return;
        }

        const uniqueCategories = new Set();
        response.data.forEach(product => {
            if (product.category) {
                product.category.split(',').forEach(cat => uniqueCategories.add(cat.trim()));
            }
        });

        console.log(`Found ${uniqueCategories.size} unique category strings.`);

        // Create the base structure for the mapping file
        const mappingObject = {};
        uniqueCategories.forEach(categoryName => {
            mappingObject[categoryName] = {
                "targetCategory": "", // <-- YOUR TO-DO: Map to your Category name
                "targetSubcategory": ""  // <-- YOUR TO-DO: Map to your Subcategory name (optional)
            };
        });

        // Ensure the directory exists
        fs.mkdirSync(path.dirname(MAPPING_FILE_PATH), { recursive: true });

        // Write the file
        fs.writeFileSync(MAPPING_FILE_PATH, JSON.stringify(mappingObject, null, 2));

        console.log(`\nSUCCESS!`);
        console.log(`Base mapping file created at: ${MAPPING_FILE_PATH}`);
        console.log(`\nPlease edit this file to map each CDO category to your internal 'targetCategory' and 'targetSubcategory'.`);

    } catch (error) {
        console.error('Failed to fetch data from CDO API:', error.message);
    }
}

fetchAndGenerateMapping();