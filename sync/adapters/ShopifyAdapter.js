/**
 * @file ShopifyAdapter.js
 * @description Adapter for synchronizing products from the 'Boton Promo' Shopify store.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');
const {
    BOTON_PROMO_SHOPIFY_STORE_DOMAIN,
    BOTON_PROMO_SHOPIFY_API_VERSION,
    BOTON_PROMO_SHOPIFY_ACCESS_TOKEN
} = process.env;

const SHOPIFY_PRODUCTS_QUERY = `
query getProducts($cursor: String) {
  products(first: 20, after: $cursor) {
    pageInfo {
      hasNextPage
      endCursor
    }
    edges {
      node {
        id
        handle
        title
        descriptionHtml
        productType
        collections(first: 10) {
          edges {
            node { title }
          }
        }
        images(first: 20) {
          edges {
            node { url }
          }
        }
        variants(first: 20) {
          edges {
            node {
              sku
              title
              price
              inventoryQuantity
            }
          }
        }
      }
    }
  }
}`;

class ShopifyAdapter {
    constructor(socket) {
        this.graphqlUrl = `https://${BOTON_PROMO_SHOPIFY_STORE_DOMAIN}/admin/api/${BOTON_PROMO_SHOPIFY_API_VERSION}/graphql.json`;
        this.headers = { 'X-Shopify-Access-Token': BOTON_PROMO_SHOPIFY_ACCESS_TOKEN };
        this.socket = socket;
        this.providerName = 'shopify'; // Internal name for loading the correct mapping file
        this.summary = { provider: 'Boton Promo', created: 0, updated: 0, skipped: 0, errors: 0, errorDetails: [] }; // User-facing name
        this.taxonomyCache = new Map();
    }

    log(message, level = 'info') {
        const fullMessage = `[Boton Promo] ${message}`; // Use user-facing name in logs
        console.log(fullMessage);
        if (this.socket) {
            this.socket.emit('log', { provider: 'Boton Promo', message, level, timestamp: new Date().toISOString() });
        }
    }

    transform(rawProduct) {
        const aggregatedVariations = {};
        let firstPrice = null;

        rawProduct.variants.edges.forEach(variantEdge => {
            const variant = variantEdge.node;
            const key = variant.sku || variant.title;
            aggregatedVariations[key] = variant.inventoryQuantity || 0;
            if (firstPrice === null) {
                firstPrice = variant.price;
            }
        });

        const allImages = rawProduct.images.edges.map(edge => edge.node.url);
        
        const categoryNames = [
            rawProduct.productType,
            ...rawProduct.collections.edges.map(edge => edge.node.title)
        ].filter(Boolean);

        return {
            canonicalProduct: {
                reference: rawProduct.handle,
                title: rawProduct.title,
                description: rawProduct.descriptionHtml,
                // --- CORRECCIÓN CLAVE ---
                // Almacenamos el producto con el nombre correcto del warehouse.
                warehouse: 'Boton Promo',
                variations: aggregatedVariations,
                price: { "Precio": firstPrice || "0" },
                image_count: allImages.length
            },
            images: allImages,
            categoryNames: categoryNames
        };
    }

    async synchronize() {
        this.log('Starting synchronization...');
        let hasNextPage = true;
        let cursor = null;

        try {
            while (hasNextPage) {
                const response = await axios.post(
                    this.graphqlUrl,
                    { query: SHOPIFY_PRODUCTS_QUERY, variables: { cursor } },
                    { headers: this.headers }
                );

                const { data, errors } = response.data;
                if (errors) throw new Error(JSON.stringify(errors, null, 2));

                const products = data.products.edges;
                this.log(`Fetched page with ${products.length} products...`);

                for (const productEdge of products) {
                    const product = productEdge.node;
                    try {
                        const { canonicalProduct, images, categoryNames } = this.transform(product);
                        const unmappedCategories = new Set();

                        const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                            this.providerName,
                            canonicalProduct,
                            categoryNames,
                            this.taxonomyCache,
                            unmappedCategories
                        );
                        
                        if (unmappedCategories.size > 0) {
                            this.log(`WARN for [${product.handle}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                        }

                        if (state === 'created') {
                            this.summary.created++;
                            this.log(`NEW: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                        } else {
                            this.summary.updated++;
                            this.log(`UPDATED: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                        }

                        for (let i = 0; i < images.length; i++) {
                            await ImageService.processAndUploadFromUrl(images[i], canonicalProduct.reference, i + 1, images.length);
                        }

                    } catch (error) {
                        this.summary.errors++;
                        this.summary.errorDetails.push({ reference: product.handle, error: error.message });
                        this.log(`Error processing product ${product.handle}: ${error.message}`, 'error');
                    }
                }

                hasNextPage = data.products.pageInfo.hasNextPage;
                cursor = data.products.pageInfo.endCursor;
            }
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Shopify API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: 'Boton Promo', error: `Connection failed: ${errorMessage}` });
        }
        
        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors, ${this.summary.skipped} skipped.`);
        
        if (this.socket) {
            this.socket.emit('summary', this.summary);
        }
        return this.summary;
    }
}

module.exports = ShopifyAdapter;