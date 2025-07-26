/**
 * @file MarpicoAdapter.js
 * @description Adapter for synchronizing products from the Marpico API.
 * This version includes defensive checks to skip products with missing essential data
 * and is correctly formatted.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

class MarpicoAdapter {
    constructor(socket) {
        this.socket = socket;
        this.providerName = 'marpico';
        this.summary = {
            provider: 'Marpico',
            created: 0,
            updated: 0,
            skipped: 0,
            errors: 0,
            errorDetails: []
        };
        this.taxonomyCache = new Map();
        this.headers = {
            'Authorization': `Api-Key ${process.env.MARPICO_AUTH_TOKEN}`
        };
    }

    log(message, level = 'info') {
        const fullMessage = `[Marpico] ${message}`;
        console.log(fullMessage);
        if (this.socket) {
            this.socket.emit('log', {
                provider: 'Marpico',
                message,
                level,
                timestamp: new Date().toISOString()
            });
        }
    }

    transform(rawProduct) {
        const aggregatedVariations = {};
        let firstPrice = null;

        if (Array.isArray(rawProduct.materiales)) {
            rawProduct.materiales.forEach(material => {
                if (material.color_nombre) {
                    aggregatedVariations[material.color_nombre] = material.inventario || 0;
                    if (firstPrice === null && material.precio) {
                        firstPrice = material.precio;
                    }
                }
            });
        }

        const allImages = Array.isArray(rawProduct.imagenes) ? rawProduct.imagenes.map(img => img.imagen) : [];

        const categoryNames = [];
        if (rawProduct.subcategoria_1 && rawProduct.subcategoria_1.nombre) categoryNames.push(rawProduct.subcategoria_1.nombre);
        if (rawProduct.subcategoria_2 && rawProduct.subcategoria_2.nombre) categoryNames.push(rawProduct.subcategoria_2.nombre);
        if (rawProduct.subcategoria_3 && rawProduct.subcategoria_3.nombre) categoryNames.push(rawProduct.subcategoria_3.nombre);

        return {
            canonicalProduct: {
                reference: rawProduct.familia,
                title: rawProduct.descripcion_comercial,
                description: rawProduct.descripcion_larga,
                warehouse: 'Marpico',
                variations: aggregatedVariations,
                price: {
                    "Precio": firstPrice || "0"
                },
                image_count: allImages.length
            },
            images: allImages,
            categoryNames: categoryNames
        };
    }

    async synchronize() {
        this.log('Starting synchronization...');
        let nextUrl = 'https://apipromocionales.marpico.co/api/inventarios/materialesAPI';

        try {
            while (nextUrl) {
                this.log(`Fetching page: ${nextUrl}`);
                const response = await axios.get(nextUrl, {
                    headers: this.headers
                });
                const data = response.data;
                const products = data.results;

                if (!Array.isArray(products)) {
                    throw new Error('API response `results` key is not an array.');
                }

                for (const product of products) {
                    // --- VALIDACIÓN DEFENSIVA ---
                    if (!product.familia || !product.descripcion_comercial) {
                        this.log(`Skipping product due to missing reference or title. Raw data: ${JSON.stringify(product)}`, 'warn');
                        this.summary.skipped++;
                        continue;
                    }

                    try {
                        const {
                            canonicalProduct,
                            images,
                            categoryNames
                        } = this.transform(product);
                        const unmappedCategories = new Set();

                        const {
                            state
                        } = await PersistenceService.findOrCreateAndUpdateProduct(
                            this.providerName,
                            canonicalProduct,
                            categoryNames,
                            this.taxonomyCache,
                            unmappedCategories
                        );

                        if (unmappedCategories.size > 0) {
                            this.log(`WARN for [${product.familia}]: Unmapped categories found: [${[...unmappedCategories].join(', ')}].`, 'warn');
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
                        this.summary.errorDetails.push({
                            reference: product.familia,
                            error: error.message
                        });
                        this.log(`Error processing product ${product.familia}: ${error.message}`, 'error');
                    }
                }
                nextUrl = data.next;
            }
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Marpico API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({
                provider: 'Marpico',
                error: `Connection failed: ${errorMessage}`
            });
        }

        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors, ${this.summary.skipped} skipped.`);

        if (this.socket) {
            this.socket.emit('summary', this.summary);
        }
        return this.summary;
    }
}

module.exports = MarpicoAdapter;