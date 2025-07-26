/**
 * @file getShopifyCategories.js
 * @description Fetches ALL unique Product Types and Collection Titles from a Shopify store
 * for the purpose of creating a manual mapping file. This version correctly queries
 * collections, not tags.
 */
require('dotenv').config();
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const {
    BOTON_PROMO_SHOPIFY_STORE_DOMAIN,
    BOTON_PROMO_SHOPIFY_API_VERSION,
    BOTON_PROMO_SHOPIFY_ACCESS_TOKEN
} = process.env;

const MAPPING_FILE_PATH = path.join(__dirname, '../sync/mappings/shopify_category_map.json');
const SHOPIFY_GRAPHQL_URL = `https://${BOTON_PROMO_SHOPIFY_STORE_DOMAIN}/admin/api/${BOTON_PROMO_SHOPIFY_API_VERSION}/graphql.json`;

// --- CONSULTA GRAPHQL CORREGIDA Y VALIDADA ---
// Pide el productType y las collections de cada producto.
const collectionsQuery = `
query getProducts($cursor: String) {
  products(first: 50, after: $cursor) {
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      node {
        productType
        collections(first: 20) {
          edges {
            node {
              title
            }
          }
        }
      }
    }
  }
}`;

async function fetchAndGenerateMapping() {
    if (!BOTON_PROMO_SHOPIFY_STORE_DOMAIN || !BOTON_PROMO_SHOPIFY_API_VERSION || !BOTON_PROMO_SHOPIFY_ACCESS_TOKEN) {
        console.error('Error: Shopify environment variables for Boton Promo are not fully configured.');
        return;
    }
    console.log('Fetching products from Shopify to extract product types and COLLECTIONS...');

    const uniqueTypes = new Set();
    const uniqueCollections = new Set();
    let hasNextPage = true;
    let cursor = null;

    try {
        while (hasNextPage) {
            const response = await axios.post(
                SHOPIFY_GRAPHQL_URL,
                { query: collectionsQuery, variables: { cursor } },
                { headers: { 'X-Shopify-Access-Token': BOTON_PROMO_SHOPIFY_ACCESS_TOKEN } }
            );

            const { data, errors } = response.data;
            if (errors) throw new Error(JSON.stringify(errors, null, 2));

            data.products.edges.forEach(edge => {
                // Extrae el tipo de producto
                if (edge.node.productType && edge.node.productType.trim() !== "") {
                    uniqueTypes.add(edge.node.productType.trim());
                }
                
                // --- LÓGICA 100% CORRECTA ---
                // Itera sobre las colecciones del producto y extrae sus títulos
                edge.node.collections.edges.forEach(collectionEdge => {
                    if (collectionEdge.node.title && collectionEdge.node.title.trim() !== "") {
                        uniqueCollections.add(collectionEdge.node.title.trim());
                    }
                });
            });

            hasNextPage = data.products.pageInfo.hasNextPage;
            cursor = data.products.pageInfo.endCursor;
            console.log(`Fetched a page... More pages remaining: ${hasNextPage}`);
        }

        console.log(`Found ${uniqueTypes.size} unique product types and ${uniqueCollections.size} unique collection titles.`);

        const mappingObject = {};
        // Combina tipos y colecciones para que puedas mapearlos todos en un solo archivo
        const allKeys = [...uniqueTypes, ...uniqueCollections];
        allKeys.sort(); // Ordena alfabéticamente para que sea más fácil de editar

        allKeys.forEach(key => {
            mappingObject[key] = {
                "targetCategory": "",
                "targetSubcategory": ""
            };
        });
        
        fs.mkdirSync(path.dirname(MAPPING_FILE_PATH), { recursive: true });
        fs.writeFileSync(MAPPING_FILE_PATH, JSON.stringify(mappingObject, null, 2));

        console.log('\nSUCCESS!');
        console.log(`Base mapping file created at: ${MAPPING_FILE_PATH}`);
        console.log(`Please edit this file to map each Shopify type/collection to your system.`);

    } catch (error) {
        const errorMessage = error.response ? JSON.stringify(error.response.data, null, 2) : error.message;
        console.error('Failed to fetch data from Shopify API:', errorMessage);
    }
}

fetchAndGenerateMapping();