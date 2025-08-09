/**
 * @file PromoopcionAdapter.js
 * @description Adapter for synchronizing products from the PromoOpcion API.
 * This version uses different request bodies for stocks and products as per documentation.
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

class PromoopcionAdapter {
    constructor(socket) {
        this.socket = socket;
        this.providerName = 'promoopcion';
        this.userFacingProviderName = 'PromoOpcion';
        
        this.credentials = {
            user: process.env.PROMOOPCION_USER,
            password: process.env.PROMOOPCION_PASSWORD
        };
        
        // --- SEPARAMOS LAS CONFIGURACIONES ---
        this.stocksPayload = { ...this.credentials }; // Body para el endpoint de stock
        this.productsPayload = { ...this.credentials }; // Body para el endpoint de productos

        this.productsUrl = 'https://promocionalesenlinea.net/api/all-products';
        this.stocksUrl = 'https://promocionalesenlinea.net/api/all-stocks';
        
        this.axiosConfig = {
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
            timeout: 300000 // 5 minutos
        };

        this.summary = { provider: this.userFacingProviderName, created: 0, updated: 0, skipped: 0, errors: 0, errorDetails: [] };
        this.taxonomyCache = new Map();
        this.stockMap = new Map();
    }

    log(message, level = 'info') {
        const fullMessage = `[${this.userFacingProviderName}] ${message}`;
        console.log(fullMessage);
        if (this.socket) this.socket.emit('log', { provider: this.userFacingProviderName, message, level, timestamp: new Date().toISOString() });
    }

    async fetchAndCacheStock() {
        this.log('Fetching all stock data...');
        try {
            const response = await axios.post(this.stocksUrl, this.stocksPayload, this.axiosConfig);
            const stocks = response.data.Stocks;
            if (!Array.isArray(stocks)) {
                 console.error('[PromoOpcion] Unexpected stock response structure:', JSON.stringify(response.data, null, 2));
                 throw new Error('Stock response key "Stocks" is not a valid array.');
            }
            
            for (const item of stocks) {
                const sku = item.Material;
                const stock = parseInt(item.Stock, 10) || 0;
                if (this.stockMap.has(sku)) {
                    this.stockMap.set(sku, this.stockMap.get(sku) + stock);
                } else {
                    this.stockMap.set(sku, stock);
                }
            }
            this.log(`Successfully cached SUM of stock for ${this.stockMap.size} unique items.`);
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Could not fetch or process stock data. ${errorMessage}`, 'error');
            throw new Error(`Could not fetch stock: ${errorMessage}`);
        }
    }

    transform(product, stockMap) {
        // ... Este método no necesita cambios, se queda igual ...
    }

    async synchronize() {
        this.log('Starting synchronization...');
        try {
            await this.fetchAndCacheStock();
            this.log('Fetching all product definitions...');
            
            // Usamos el payload específico para productos, sin el parámetro 'format'
            const response = await axios.post(this.productsUrl, this.productsPayload, this.axiosConfig);
            const responseData = response.data;

            // La misma validación robusta de antes
            if (responseData.success === false) {
                 throw new Error(`API returned a failure message: ${responseData.respusta || 'No details provided'}`);
            }

            const products = responseData.Productos;

            if (!Array.isArray(products)) {
                console.error('[PromoOpcion] Unexpected API response structure for products:', JSON.stringify(responseData, null, 2));
                throw new Error('Main product response key "respusta" exists but is not an array.');
            }
            
            this.log(`Found ${products.length} parent products to process.`);
            // ... El resto del bucle 'for' para procesar productos se mantiene exactamente igual ...

            for (const product of products) {
                if (!product.skuPadre || !Array.isArray(product.hijos) || product.hijos.length === 0) {
                    this.log(`Skipping product ${product.nombrePadre || 'N/A'} (${product.skuPadre}) - no reference or variants.`, 'warn');
                    this.summary.skipped++;
                    continue;
                }
                try {
                    const { canonicalProduct, imageUrls, categoryNames } = this.transform(product, this.stockMap);
                    
                    if (Object.keys(canonicalProduct.variations).length === 0) {
                        this.log(`Skipping product ${canonicalProduct.reference} - no active variants found.`, 'warn');
                        this.summary.skipped++;
                        continue;
                    }

                    const processedImageFiles = [];
                    for (const url of imageUrls) {
                        const fileName = await ImageService.processAndUploadFromUrl(url, canonicalProduct.reference);
                        if (fileName) processedImageFiles.push(fileName);
                    }
                    canonicalProduct.image_files = processedImageFiles;
                    canonicalProduct.image_count = processedImageFiles.length;

                    const unmappedCategories = new Set();
                    const { state } = await PersistenceService.findOrCreateAndUpdateProduct(this.providerName, canonicalProduct, categoryNames, this.taxonomyCache, unmappedCategories);

                    if (unmappedCategories.size > 0) this.log(`WARN for [${product.skuPadre}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                    if (state === 'created') this.summary.created++; else this.summary.updated++;
                    this.log(`${state === 'created' ? 'NEW' : 'UPDATED'}: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                } catch (error) {
                    this.summary.errors++;
                    this.summary.errorDetails.push({ reference: product.skuPadre, error: error.message });
                    this.log(`Error processing product ${product.skuPadre}: ${error.message}`, 'error');
                }
            }

        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: this.userFacingProviderName, error: `Connection failed: ${errorMessage}` });
        }
        
        this.log('Synchronization finished.');
        this.log(`Summary: ${this.summary.created} created, ${this.summary.updated} updated, ${this.summary.errors} errors, ${this.summary.skipped} skipped.`);
        if (this.socket) this.socket.emit('summary', this.summary);
        return this.summary;
    }
}

PromoopcionAdapter.prototype.transform = function(product, stockMap) {
    const aggregatedVariations = {};
    const imageUrls = new Set();
    let firstPrice = null;

    if (Array.isArray(product.imagenesPadre)) product.imagenesPadre.forEach(img => img && imageUrls.add(img));

    if (Array.isArray(product.hijos)) {
        for (const variant of product.hijos) {
            if (variant.estatus !== '1') continue;
            const stock = stockMap.get(variant.skuHijo) || 0;
            aggregatedVariations[variant.color || 'N/A'] = stock;
            if (firstPrice === null && variant.precio && parseFloat(variant.precio) > 0) firstPrice = variant.precio.toString();
            if (Array.isArray(variant.imagenesHijo)) variant.imagenesHijo.forEach(img => img && imageUrls.add(img));
        }
    }
    
    const categoryNames = [product.categorias, product.subCategorias].map(c => c ? c.replace(/,\s*$/, '').trim() : null).filter(Boolean);

    const canonicalProduct = {
        reference: product.skuPadre,
        title: product.nombrePadre,
        description: product.descripcion,
        warehouse: this.userFacingProviderName,
        variations: aggregatedVariations,
        price: { "Precio": firstPrice || "0" },
        image_count: 0,
        image_files: []
    };

    return { canonicalProduct, imageUrls: [...imageUrls], categoryNames };
};

module.exports = PromoopcionAdapter;