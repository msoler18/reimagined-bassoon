/**
 * @file getMarpicoCategories.js
 * @description A script to fetch all unique category names from the paginated Marpico API
 * and generate a base JSON file for manual mapping. This version includes the correct
 * Authorization header format required by the API.
 */

require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const MAPPING_FILE_PATH = path.join(__dirname, '../sync/mappings/marpico_category_map.json');

async function fetchAndGenerateMapping() {
  console.log('Fetching products from Marpico API to extract categories...');

  const authToken = process.env.MARPICO_AUTH_TOKEN;
  if (!authToken) {
    console.error('Error: MARPICO_AUTH_TOKEN is not defined in your .env file.');
    return;
  }

  // Initial URL for the first page
  let nextUrl = 'https://apipromocionales.marpico.co/api/inventarios/materialesAPI';
  const uniqueCategories = new Set();

  try {
    // Loop through all pages of the API response
    while (nextUrl) {
      console.log(`Fetching page: ${nextUrl}`);
      const response = await axios.get(nextUrl, {
        headers: {
          // --- THE CRITICAL FIX ---
          // The API requires the token to be wrapped in double quotes.
          'Authorization': `Api-Key ${authToken}`
        }
      });

      const data = response.data;
      if (!data || !Array.isArray(data.results)) {
        throw new Error('API response is missing or the `results` key is not an array.');
      }

      // Extract category names from each product on the page
      data.results.forEach(product => {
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
      
      // Get the URL for the next page, or null if it's the last page
      nextUrl = data.next;
    }

    console.log(`\nFound ${uniqueCategories.size} unique category strings.`);

    // Create the mapping object structure
    const mappingObject = {};
    [...uniqueCategories].sort().forEach(categoryName => {
      mappingObject[categoryName] = {
        "targetCategory": "",
        "targetSubcategory": ""
      };
    });

    // Write the JSON file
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