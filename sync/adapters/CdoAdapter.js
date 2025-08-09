/**
 * @file CdoAdapter.js
 * @description Adapter for CDO. Based on the original functional version, but with
 * robust variant grouping and the new image handling logic.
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
            this.socket.emit('log', { provider: 'CDO', message, level, timestamp: new Date().toISOString() });
        }
    }

    // Función para obtener la referencia base de la variante.
    // La API de CDO es peculiar. 'BOLIGRAFO "OTTO"' tiene código 'BP240'. 'BOLIGRAFO "NANDO"' tiene 'BP241-Azul'.
    // Esta función intenta normalizar eso al código base.
    _getBaseReference(code) {
        if (typeof code !== 'string') return null;
        const parts = code.split('-');
        if (parts.length > 1) {
            // Intenta ser inteligente: si la última parte es un color, quítala.
            const lastPart = parts[parts.length - 1].toLowerCase();
            const commonColors = ['azul', 'rojo', 'verde', 'negro', 'blanco', 'amarillo', 'naranja', 'plata', 'dorado'];
            if (commonColors.some(color => lastPart.includes(color))) {
                 parts.pop();
                 return parts.join('-');
            }
        }
        return code;
    }

    async synchronize() {
        this.log('Starting synchronization...');
        try {
            const response = await this.api.get('/products');
            // La API de CDO devuelve un array donde cada elemento es un producto, PERO a veces un producto padre está dividido en varios elementos.
            const rawProductList = response.data;
            if (!Array.isArray(rawProductList)) throw new Error('API response is not an array.');
            
            this.log(`Received ${rawProductList.length} items. Grouping them by base product...`);

            // --- LÓGICA DE AGRUPACIÓN ---
            const groupedProducts = new Map();

            for (const productData of rawProductList) {
                // La clave de agrupación será la referencia base.
                const groupKey = this._getBaseReference(productData.code);
                if (!groupKey) continue;
                
                if (!groupedProducts.has(groupKey)) {
                    // Si no existe, creamos el grupo con los datos del primer producto que encontramos.
                    groupedProducts.set(groupKey, {
                        ...productData, // Copiamos todos los datos del primer producto
                        variants: [],    // Sobrescribimos 'variants' con un array vacío para llenarlo
                    });
                }
                
                // Agregamos todas las variantes del item actual al grupo.
                if (Array.isArray(productData.variants)) {
                    const group = groupedProducts.get(groupKey);
                    group.variants.push(...productData.variants);
                }
            }

            this.log(`Grouped into ${groupedProducts.size} parent products. Processing...`);
            
            // --- PROCESAR LOS GRUPOS ---
            for (const [reference, parentProduct] of groupedProducts.entries()) {
                if (!parentProduct.variants || parentProduct.variants.length === 0) {
                    this.log(`Skipping product ${parentProduct.name} (${reference}) - no variants found.`, 'warn');
                    this.summary.skipped++;
                    continue;
                }

                try {
                    // Ahora construimos el producto canónico a partir del grupo
                    const aggregatedVariations = {};
                    const imageUrls = new Set();
                    let firstPrice = null;

                    for(const variant of parentProduct.variants) {
                        if (variant.color) aggregatedVariations[variant.color] = parseInt(variant.stock_available, 10) || 0;
                        if (firstPrice === null) firstPrice = variant.net_price;
                        if (variant.picture && variant.picture.original) imageUrls.add(variant.picture.original);
                        if (variant.detail_picture && variant.detail_picture.original) imageUrls.add(variant.detail_picture.original);
                    }

                    const canonicalProduct = {
                        reference: reference, // La referencia es la clave del grupo
                        title: parentProduct.name.replace(/\s*\([^)]+\)$/, '').trim(), // Limpiamos el título
                        description: parentProduct.description,
                        warehouse: 'CDO',
                        variations: aggregatedVariations,
                        price: { "Precio": firstPrice || "0" },
                        image_count: 0,
                        image_files: []
                    };
                    
                    const processedImageFiles = [];
                    for (const url of imageUrls) {
                        const fileName = await ImageService.processAndUploadFromUrl(url, canonicalProduct.reference);
                        if (fileName) processedImageFiles.push(fileName);
                    }
                    canonicalProduct.image_files = processedImageFiles;
                    canonicalProduct.image_count = processedImageFiles.length;

                    const categoryNames = parentProduct.category ? parentProduct.category.split(',').map(c => c.trim()) : [];
                    const unmappedCategories = new Set();

                    const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                        this.providerName,
                        canonicalProduct,
                        categoryNames,
                        this.taxonomyCache,
                        unmappedCategories
                    );

                    if (unmappedCategories.size > 0) this.log(`WARN for [${reference}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                    if (state === 'created') this.summary.created++; else this.summary.updated++;
                    this.log(`${state === 'created' ? 'NEW' : 'UPDATED'}: ${canonicalProduct.reference} - ${canonicalProduct.title}`);

                } catch (error) {
                    this.summary.errors++;
                    this.summary.errorDetails.push({ reference: reference, error: error.message });
                    this.log(`Error processing product group ${reference}: ${error.message}`, 'error');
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