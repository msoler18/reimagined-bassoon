/**
 * @file CdoAdapter.js
 * @description Adapter for CDO. Implements the new image handling logic.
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

    log(message, level = 'info') {
        const fullMessage = `[CDO] ${message}`;
        console.log(fullMessage);
        if (this.socket) {
            this.socket.emit('log', {
                provider: 'CDO',
                message,
                level,
                timestamp: new Date().toISOString()
            });
        }
    }

    transform(rawProduct) {
        const aggregatedVariations = {};
        let firstPrice = null;
        const imageUrls = new Set(); // Usar un Set para evitar URLs duplicadas

        rawProduct.variants.forEach(variant => {
            aggregatedVariations[variant.color] = parseInt(variant.stock_available, 10) || 0;
            if (firstPrice === null) firstPrice = variant.net_price;
            if (variant.picture && variant.picture.original) imageUrls.add(variant.picture.original);
            if (variant.detail_picture && variant.detail_picture.original) imageUrls.add(variant.detail_picture.original);
        });

        const canonicalProduct = {
            reference: rawProduct.code,
            title: rawProduct.name,
            description: rawProduct.description,
            warehouse: 'CDO',
            variations: aggregatedVariations,
            price: { "Precio": firstPrice || "0" },
            // Los campos de imagen se llenarán después de procesarlas
            image_count: 0,
            image_files: []
        };
        
        return {
            canonicalProduct,
            imageUrls: [...imageUrls], // Devolver un array de URLs únicas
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
                    // 1. Transformar datos básicos
                    const { canonicalProduct, imageUrls, categoryNames } = this.transform(product);
                    
                    // 2. Procesar imágenes y recolectar nombres de archivo
                    const processedImageFiles = [];
                    for (const url of imageUrls) {
                        const fileName = await ImageService.processAndUploadFromUrl(url, canonicalProduct.reference);
                        if (fileName) {
                            processedImageFiles.push(fileName);
                        }
                    }
                    canonicalProduct.image_files = processedImageFiles;
                    canonicalProduct.image_count = processedImageFiles.length;

                    // 3. Persistir en la base de datos
                    const unmappedCategories = new Set();
                    const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                        this.providerName,
                        canonicalProduct,
                        categoryNames,
                        this.taxonomyCache,
                        unmappedCategories
                    );

                    if (unmappedCategories.size > 0) this.log(`WARN for [${product.code}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                    if (state === 'created') this.summary.created++; else this.summary.updated++;
                    this.log(`${state === 'created' ? 'NEW' : 'UPDATED'}: ${canonicalProduct.reference} - ${canonicalProduct.title}`);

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