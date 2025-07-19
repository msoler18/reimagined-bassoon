/**
 * @file CdoAdapter.js
 * @description Adapter for synchronizing products from the CDO Promocionales API.
 * It fetches products, transforms them into the canonical format, and uses
 * services for persistence and image processing.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

class CdoAdapter {
    /**
     * @param {object} socket - The socket.io instance for real-time logging.
     */
    constructor(socket) {
        this.api = axios.create({
            baseURL: 'http://api.colombia.cdopromocionales.com/v1',
            params: { auth_token: process.env.CDO_AUTH_TOKEN }
        });
        this.socket = socket;
        this.providerName = 'CDO';
        this.summary = {
            provider: this.providerName,
            created: 0,
            updated: 0,
            skipped: 0,
            errors: 0,
            errorDetails: []
        };
        // This cache will prevent looking up the same category over and over.
        this.taxonomyCache = new Map();
    }

    /**
     * Logs a message to the console and emits it to the client via socket.io.
     * @param {string} message - The message to log.
     * @param {'info' | 'error' | 'warn'} level - The log level.
     */
    log(message, level = 'info') {
        const fullMessage = `[${this.providerName}] ${message}`;
        console.log(fullMessage);
        if (this.socket) {
            this.socket.emit('log', {
                provider: this.providerName,
                message,
                level,
                timestamp: new Date().toISOString()
            });
        }
    }

    /**
     * Transforms a raw product and variant from the CDO API into our canonical product format.
     * @param {object} rawProduct - The raw product object from the API.
     * @param {object} rawVariant - The raw variant object from the API.
     * @returns {object} The product data in our internal, standardized format.
     */
    transform(rawProduct, rawVariant) {
        // Create a unique reference for the variant.
        const reference = `${rawProduct.code}-${rawVariant.color.replace(/\s+/g, '')}`;
        
        return {
            // Core Fields
            reference: reference,
            title: `${rawProduct.name} (${rawVariant.color})`,
            description: rawProduct.description,
            warehouse: this.providerName,
            
            // JSONB Fields formatted for our utilities
            variations: { [rawVariant.color]: parseInt(rawVariant.stock_available, 10) || 0 },
            price: { "Precio": rawVariant.net_price },
            
            // Image count - based on the structure you provided
            image_count: (rawVariant.picture ? 1 : 0) + (rawVariant.detail_picture ? 1 : 0),
        };
    }

    /**
     * Executes the entire synchronization process for this provider.
     * @returns {Promise<object>} The final summary of the operation.
     */
    async synchronize() {
        this.log('Starting synchronization...');

        try {
            const response = await this.api.get('/products');
            const products = response.data; // Assuming the full list is returned

            if (!Array.isArray(products)) {
                throw new Error('API response is not an array of products.');
            }
            
            this.log(`Found ${products.length} parent products to process.`);

            for (const product of products) {
                if (!product.variants || product.variants.length === 0) {
                    this.log(`Skipping product ${product.code} as it has no variants.`, 'warn');
                    this.summary.skipped++;
                    continue;
                }

                for (const variant of product.variants) {
                    const variantRef = `${product.code}-${variant.color}`;
                    try {
                        // 1. Transform data
                        const canonicalProduct = this.transform(product, variant);
                        const categoryNames = product.category ? product.category.split(',').map(c => c.trim()) : [];
                        
                        // 2. Persist to DB
                        const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                            canonicalProduct, 
                            categoryNames, 
                            this.taxonomyCache
                        );

                        if (state === 'created') {
                            this.summary.created++;
                            this.log(`NEW: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                        } else {
                            this.summary.updated++;
                        }

                        // 3. Process images
                        if (variant.picture && variant.picture.original) {
                            await ImageService.processAndUploadFromUrl(variant.picture.original, canonicalProduct.reference, 1, canonicalProduct.image_count);
                        }
                        if (variant.detail_picture && variant.detail_picture.original) {
                            await ImageService.processAndUploadFromUrl(variant.detail_picture.original, canonicalProduct.reference, 2, canonicalProduct.image_count);
                        }

                    } catch (error) {
                        this.summary.errors++;
                        this.summary.errorDetails.push({ reference: variantRef, error: error.message });
                        this.log(`Error processing variant ${variantRef}: ${error.message}`, 'error');
                    }
                }
            }
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Could not connect to or process response from CDO API. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: this.providerName, error: `Connection failed: ${errorMessage}` });
        }
        
        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors.`);
        
        if (this.socket) {
            this.socket.emit('summary', this.summary);
        }
        return this.summary;
    }
}

module.exports = CdoAdapter;