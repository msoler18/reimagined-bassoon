/**
 * @file MarpicoAdapter.js
 * @description Production version that processes all products from Marpico's API.
 * Implements the two-step API call process and robustly parses the detailed 
 * inventory and pricing structure.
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

    /**
     * Filtra y normaliza el array de imágenes para asegurar consistencia
     * @param {Array} rawImages - Array de URLs de imágenes del API
     * @param {string} reference - Referencia del producto
     * @returns {Array} Array filtrado de URLs de imágenes únicas
     */
    filterAndNormalizeImages(rawImages, reference) {
        if (!Array.isArray(rawImages)) return [];
        
        const uniqueImages = new Set();
        const filteredImages = [];
        
        for (const imgUrl of rawImages) {
            if (imgUrl && typeof imgUrl === 'string') {
                const normalizedUrl = imgUrl.trim();
                
                // Evitar duplicados
                if (!uniqueImages.has(normalizedUrl)) {
                    uniqueImages.add(normalizedUrl);
                    filteredImages.push(normalizedUrl);
                }
            }
        }
        
        this.log(`Filtered ${rawImages.length} images to ${filteredImages.length} unique images for ${reference}`);
        return filteredImages;
    }

    transform(productInfo, materials) {
        const canonicalProduct = {
            reference: productInfo.familia,
            title: productInfo.descripcion_comercial || productInfo.familia,
            description: productInfo.descripcion_larga || productInfo.descripcion_comercial,
            warehouse: 'Marpico',
        };

        // NO procesamos imágenes aquí, lo haremos de forma asíncrona después
        canonicalProduct.image_count = 0; // Se actualizará después

        // Solo añadimos los campos 'variations' y 'price' si tenemos datos de materiales.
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

                    if (firstPrice === null && material.precio) {
                        firstPrice = material.precio;
                    }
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
        this.log('Starting FULL synchronization (no limits)...');
        const listUrl = 'https://apipromocionales.marpico.co/api/inventarios/materialesAPI';

        try {
            let processedCount = 0;
            const startTime = Date.now();

            // PASO 1: Obtener la lista completa de productos
            this.log(`Fetching main product list from: ${listUrl}`);
            const listResponse = await axios.get(listUrl, { headers: this.headers });
            const productsList = listResponse.data.results;

            if (!Array.isArray(productsList)) {
                throw new Error('API response `results` key is not an array.');
            }
            
            const totalProducts = productsList.length;
            this.log(`Found ${totalProducts} products to process (processing ALL)`);

            // Procesamos TODOS los productos
            for (const productInfo of productsList) {
                if (!productInfo.familia) {
                    this.log(`Skipping product with missing reference: ${JSON.stringify(productInfo)}`, 'warn');
                    this.summary.skipped++;
                    continue;
                }

                try {
                    // PASO 2: Obtener inventario detallado
                    this.log(`[${processedCount + 1}/${totalProducts}] Fetching inventory for ${productInfo.familia}...`);
                    const detailUrl = `https://apipromocionales.marpico.co/api/inventarios/materialesAPIByProducto?producto=${productInfo.familia}`;
                    const detailResponse = await axios.get(detailUrl, { headers: this.headers });
                    
                    const materials = detailResponse.data[0]?.materiales; 

                    // PASO 3: Transformar datos (sin procesar imágenes aún)
                    const { canonicalProduct, rawImages, categoryNames } = this.transform(productInfo, materials);
                    const unmappedCategories = new Set();
                    
                    // PASO 4: Guardar producto en DB
                    const { product, state } = await PersistenceService.findOrCreateAndUpdateProduct(
                        this.providerName, canonicalProduct, categoryNames, this.taxonomyCache, unmappedCategories
                    );

                    if (state === 'created') {
                        this.summary.created++;
                        this.log(`NEW: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                    } else {
                        this.summary.updated++;
                        this.log(`UPDATED: ${canonicalProduct.reference} - ${canonicalProduct.title}`);
                    }

                    if (unmappedCategories.size > 0) {
                        this.log(`WARN for [${productInfo.familia}]: Unmapped categories: [${[...unmappedCategories].join(', ')}].`, 'warn');
                    }

                    // PASO 5: Procesar y filtrar imágenes
                    const validImages = this.filterAndNormalizeImages(rawImages, canonicalProduct.reference);
                    
                    if (validImages.length > 0) {
                        this.log(`Processing ${validImages.length} images for ${canonicalProduct.reference}`);
                        
                        let successfulUploads = 0;
                        let failedUploads = 0;
                        
                        for (let i = 0; i < validImages.length; i++) {
                            try {
                                const uploadResult = await ImageService.processAndUploadFromUrl(
                                    validImages[i], 
                                    canonicalProduct.reference, 
                                    i + 1, 
                                    validImages.length
                                );
                                
                                if (uploadResult) {
                                    successfulUploads++;
                                } else {
                                    failedUploads++;
                                }
                            } catch (error) {
                                failedUploads++;
                                this.log(`Failed to process image ${i + 1} of ${validImages.length} for ${canonicalProduct.reference}: ${error.message}`, 'warn');
                            }
                        }
                        
                        // Actualizar image_count con el número de imágenes exitosas
                        const finalImageCount = successfulUploads > 0 ? validImages.length : product.image_count;
                        if (product.image_count !== finalImageCount) {
                            await product.update({ image_count: finalImageCount });
                            this.log(`Updated image_count to ${finalImageCount} for ${canonicalProduct.reference} (${successfulUploads} successful, ${failedUploads} failed)`);
                        }
                    }
                    
                    processedCount++;
                    
                    // Mostrar progreso cada 10 productos
                    if (processedCount % 10 === 0) {
                        const elapsedTime = (Date.now() - startTime) / 1000;
                        const avgTimePerProduct = elapsedTime / processedCount;
                        const estimatedTimeRemaining = avgTimePerProduct * (totalProducts - processedCount);
                        
                        this.log(`Progress: ${processedCount}/${totalProducts} products processed. ` +
                                `Estimated time remaining: ${Math.round(estimatedTimeRemaining / 60)} minutes`);
                    }

                } catch (error) {
                    this.summary.errors++;
                    this.summary.errorDetails.push({ reference: productInfo.familia, error: error.message });
                    this.log(`Error processing product ${productInfo.familia}: ${error.message}`, 'error');
                    
                    // Si hay muchos errores consecutivos, podría ser un problema de API
                    if (this.summary.errors > 10 && this.summary.errors > processedCount * 0.5) {
                        this.log('Too many errors detected. Stopping synchronization.', 'error');
                        break;
                    }
                }
            }
            
            const totalTime = (Date.now() - startTime) / 1000;
            this.log(`Synchronization completed in ${Math.round(totalTime / 60)} minutes`);
            
        } catch (error) {
            const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
            this.log(`FATAL: Marpico API connection failed. Details: ${errorMessage}`, 'error');
            this.summary.errors++;
            this.summary.errorDetails.push({ provider: 'Marpico', error: `Connection failed: ${errorMessage}` });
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