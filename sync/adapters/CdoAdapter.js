/**
 * @file CdoAdapter.js
 * @description Adapter for CDO. All CDO-specific logic, including data cleaning,
 * happens here before passing a standardized object to the PersistenceService.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

class CdoAdapter {
    constructor(socket) {
        this.api = axios.create({
            baseURL: 'http://api.colombia.cdopromocionales.com/v1',
            params: { auth_token: process.env.CDO_AUTH_TOKEN }
        });
        this.socket = socket;
        this.providerName = 'cdo';
        this.summary = { provider: 'CDO', created: 0, updated: 0, skipped: 0, errors: 0, errorDetails: [] };
        this.taxonomyCache = new Map();
    }

    log(message, level = 'info') { /* ... */ }

    transform(rawProduct) {
        const aggregatedVariations = {};
        let firstPrice = null;
        const allImages = [];

        rawProduct.variants.forEach(variant => {
            aggregatedVariations[variant.color] = parseInt(variant.stock_available, 10) || 0;
            if (firstPrice === null) firstPrice = variant.net_price;
            if (variant.picture && variant.picture.original) allImages.push(variant.picture.original);
            if (variant.detail_picture && variant.detail_picture.original) allImages.push(variant.detail_picture.original);
        });

        return {
            canonicalProduct: {
                reference: rawProduct.code,
                title: rawProduct.name,
                description: rawProduct.description,
                // --- LÓGICA DE LIMPIEZA ESPECÍFICA DE CDO ---
                // Siempre generamos el nombre de bodega correcto y estandarizado.
                warehouse: 'CDO',
                variations: aggregatedVariations,
                price: { "Precio": firstPrice || "0" },
                image_count: allImages.length
            },
            images: allImages,
            categoryNames: rawProduct.category ? rawProduct.category.split(',').map(c => c.trim()) : []
        };
    }

    async synchronize() {
        this.log('Starting synchronization...');
        try {
            const response = await this.api.get('/products');
            const products = response.data;
            if (!Array.isArray(products)) throw new Error('API response is not an array.');
            this.log(`Found ${products.length} parent products to process.`);

            for (const product of products) {
                if (!product.variants || product.variants.length === 0) {
                    this.log(`Skipping product ${product.code} (no variants).`, 'warn');
                    this.summary.skipped++;
                    continue;
                }

                try {
                    const { canonicalProduct, images, categoryNames } = this.transform(product);
                    const unmappedCategories = new Set();

                    const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                        this.providerName,
                        canonicalProduct, // El objeto ya está limpio y estandarizado
                        categoryNames,
                        this.taxonomyCache,
                        unmappedCategories
                    );

                    if (unmappedCategories.size > 0) {
                        this.log(`WARN for [${product.code}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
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
                    this.summary.errorDetails.push({ reference: product.code, error: error.message });
                    this.log(`Error processing product ${product.code}: ${error.message}`, 'error');
                }
            }
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: CDO API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: 'CDO', error: `Connection failed: ${errorMessage}` });
        }
        
        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors, ${this.summary.skipped} skipped.`);
        
        if (this.socket) {
            this.socket.emit('summary', this.summary);
        }
        return this.summary;
    }
}

module.exports = CdoAdapter;