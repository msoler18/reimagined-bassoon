/**
 * @file MarpicoAdapter.js
 * @description Adapter for Marpico. Implements the new image handling logic.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

class MarpicoAdapter {
    constructor(socket) {
        this.socket = socket;
        this.providerName = 'marpico';
        this.summary = { provider: 'Marpico', created: 0, updated: 0, skipped: 0, errors: 0, errorDetails: [] };
        this.taxonomyCache = new Map();
        this.headers = { 'Authorization': `Api-Key ${process.env.MARPICO_AUTH_TOKEN}` };
    }

    log(message, level = 'info') {
        const fullMessage = `[Marpico] ${message}`;
        console.log(fullMessage);
        if (this.socket) {
            this.socket.emit('log', { provider: 'Marpico', message, level, timestamp: new Date().toISOString() });
        }
    }

    filterAndNormalizeImages(rawImages) {
        if (!Array.isArray(rawImages)) return [];
        const uniqueImages = new Set();
        rawImages.forEach(imgUrl => {
            if (imgUrl && typeof imgUrl === 'string') {
                uniqueImages.add(imgUrl.trim());
            }
        });
        return [...uniqueImages];
    }

    transform(productInfo, materials) {
        const canonicalProduct = {
            reference: productInfo.familia,
            title: productInfo.descripcion_comercial || productInfo.familia,
            description: productInfo.descripcion_larga || productInfo.descripcion_comercial,
            warehouse: 'Marpico',
            image_count: 0,
            image_files: []
        };

        if (Array.isArray(materials) && materials.length > 0) {
            const aggregatedVariations = {};
            let firstPrice = null;
            materials.forEach(material => {
                const key = material.color_nombre || material.variedad;
                if (key && key.trim()) {
                    let stock = 0;
                    if (Array.isArray(material.inventario_almacen) && material.inventario_almacen.length > 0) {
                        stock = parseInt(material.inventario_almacen[0].cantidad, 10) || 0;
                    }
                    aggregatedVariations[key.trim()] = stock;
                    if (firstPrice === null && material.precio) firstPrice = material.precio;
                }
            });
            if (Object.keys(aggregatedVariations).length > 0) {
                canonicalProduct.variations = aggregatedVariations;
                canonicalProduct.price = { "Precio": String(firstPrice || "0") };
            }
        }

        const categoryNames = [];
        if (productInfo.subcategoria_1 && productInfo.subcategoria_1.nombre) categoryNames.push(productInfo.subcategoria_1.nombre);
        if (productInfo.subcategoria_2 && productInfo.subcategoria_2.nombre) categoryNames.push(productInfo.subcategoria_2.nombre);
        if (productInfo.subcategoria_3 && productInfo.subcategoria_3.nombre) categoryNames.push(productInfo.subcategoria_3.nombre);

        return {
            canonicalProduct,
            rawImages: productInfo.imagenes || [],
            categoryNames
        };
    }

    async synchronize() {
        this.log('Starting FULL synchronization...');
        const listUrl = 'https://apipromocionales.marpico.co/api/inventarios/materialesAPI';
        try {
            this.log(`Fetching main product list from: ${listUrl}`);
            const listResponse = await axios.get(listUrl, { headers: this.headers });
            const productsList = listResponse.data.results;
            if (!Array.isArray(productsList)) throw new Error('API response `results` key is not an array.');
            
            this.log(`Found ${productsList.length} products to process.`);
            for (const productInfo of productsList) {
                if (!productInfo.familia) {
                    this.log(`Skipping product with missing reference: ${JSON.stringify(productInfo)}`, 'warn');
                    this.summary.skipped++;
                    continue;
                }
                try {
                    const detailUrl = `https://apipromocionales.marpico.co/api/inventarios/materialesAPIByProducto?producto=${productInfo.familia}`;
                    const detailResponse = await axios.get(detailUrl, { headers: this.headers });
                    const materials = detailResponse.data[0]?.materiales; 

                    const { canonicalProduct, rawImages, categoryNames } = this.transform(productInfo, materials);
                    
                    const validImages = this.filterAndNormalizeImages(rawImages);
                    const processedImageFiles = [];
                    for (const imageUrl of validImages) {
                        const fileName = await ImageService.processAndUploadFromUrl(imageUrl, canonicalProduct.reference);
                        if (fileName) {
                            processedImageFiles.push(fileName);
                        }
                    }
                    canonicalProduct.image_files = processedImageFiles;
                    canonicalProduct.image_count = processedImageFiles.length;

                    const unmappedCategories = new Set();
                    const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                        this.providerName, canonicalProduct, categoryNames, this.taxonomyCache, unmappedCategories
                    );

                    if (unmappedCategories.size > 0) this.log(`WARN for [${productInfo.familia}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                    if (state === 'created') this.summary.created++; else this.summary.updated++;
                    this.log(`${state === 'created' ? 'NEW' : 'UPDATED'}: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                } catch (error) {
                    this.summary.errors++;
                    this.summary.errorDetails.push({ reference: productInfo.familia, error: error.message });
                    this.log(`Error processing product ${productInfo.familia}: ${error.message}`, 'error');
                }
            }
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Marpico API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: 'Marpico', error: `Connection failed: ${errorMessage}` });
        }
        
        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors, ${this.summary.skipped} skipped.`);
        if (this.socket) this.socket.emit('summary', this.summary);
        return this.summary;
    }
}

module.exports = MarpicoAdapter;