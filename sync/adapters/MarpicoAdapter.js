/**
 * @file MarpicoAdapter.js
 * @description Adapter for Marpico API integration with memory-optimized batch processing
 * @version 2.0.0
 */

const axios = require('axios');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');

// Configuration constants
const CONFIG = {
    API: {
        BASE_URL: 'https://apipromocionales.marpico.co/api',
        ENDPOINTS: {
            PRODUCTS: '/inventarios/materialesAPI',
            PRODUCT_DETAIL: '/inventarios/materialesAPIByProducto'
        },
        TIMEOUT: 30000,
        MAX_CONTENT_LENGTH: 50 * 1024 * 1024,
        MAX_BODY_LENGTH: 50 * 1024 * 1024,
        RETRY_ATTEMPTS: 3,
        RETRY_DELAY: 1000
    },
    PROCESSING: {
        BATCH_SIZE: 25,
        MAX_IMAGES_PER_PRODUCT: 10,
        IMAGE_TIMEOUT: 15000,
        BATCH_DELAY: 2000,
        GC_INTERVAL: 50
    },
    LOGGING: {
        LEVELS: {
            DEBUG: 'debug',
            INFO: 'info',
            WARN: 'warn',
            ERROR: 'error'
        }
    }
};

/**
 * MarpicoAdapter - Handles synchronization with Marpico API
 */
class MarpicoAdapter {
    /**
     * @param {Object} socket - Socket.io instance for real-time updates
     */
    constructor(socket) {
        this.validateEnvironment();
        
        this.socket = socket;
        this.providerName = 'marpico';
        this.taxonomyCache = new Map();
        
        // Initialize summary with proper structure
        this.initializeSummary();
        
        // Configure axios instance with retry logic
        this.axiosInstance = this.createAxiosInstance();
    }

    /**
     * Validates required environment variables
     * @throws {Error} If required environment variables are missing
     */
    validateEnvironment() {
        if (!process.env.MARPICO_AUTH_TOKEN) {
            throw new Error('MARPICO_AUTH_TOKEN environment variable is not set');
        }
    }

    /**
     * Initializes the summary object
     */
    initializeSummary() {
        this.summary = {
            provider: 'Marpico',
            created: 0,
            updated: 0,
            skipped: 0,
            errors: 0,
            errorDetails: [],
            startTime: null,
            endTime: null,
            duration: null
        };
    }

    /**
     * Creates configured axios instance with interceptors
     * @returns {Object} Axios instance
     */
    createAxiosInstance() {
        const instance = axios.create({
            baseURL: CONFIG.API.BASE_URL,
            timeout: CONFIG.API.TIMEOUT,
            maxContentLength: CONFIG.API.MAX_CONTENT_LENGTH,
            maxBodyLength: CONFIG.API.MAX_BODY_LENGTH,
            headers: {
                'Authorization': `Api-Key ${process.env.MARPICO_AUTH_TOKEN}`,
                'Content-Type': 'application/json'
            }
        });

        // Add retry interceptor
        instance.interceptors.response.use(
            response => response,
            async error => {
                const config = error.config;
                
                if (!config || !config.retry) {
                    config.retry = 0;
                }
                
                if (config.retry >= CONFIG.API.RETRY_ATTEMPTS) {
                    return Promise.reject(error);
                }
                
                config.retry += 1;
                
                // Exponential backoff
                const delay = CONFIG.API.RETRY_DELAY * Math.pow(2, config.retry - 1);
                
                this.log(`Retry attempt ${config.retry} after ${delay}ms`, CONFIG.LOGGING.LEVELS.WARN);
                
                await new Promise(resolve => setTimeout(resolve, delay));
                
                return instance(config);
            }
        );

        return instance;
    }

    /**
     * Logs messages with different levels
     * @param {string} message - Message to log
     * @param {string} level - Log level (info, warn, error, debug)
     * @param {Object} metadata - Additional metadata to log
     */
    log(message, level = CONFIG.LOGGING.LEVELS.INFO, metadata = {}) {
        const timestamp = new Date().toISOString();
        const fullMessage = `[${timestamp}] [Marpico] ${message}`;
        
        // Console logging based on level
        switch (level) {
            case CONFIG.LOGGING.LEVELS.ERROR:
                console.error(fullMessage, metadata);
                break;
            case CONFIG.LOGGING.LEVELS.WARN:
                console.warn(fullMessage, metadata);
                break;
            case CONFIG.LOGGING.LEVELS.DEBUG:
                if (process.env.DEBUG) {
                    console.debug(fullMessage, metadata);
                }
                break;
            default:
                console.log(fullMessage, metadata);
        }
        
        // Emit to socket if available
        if (this.socket) {
            this.socket.emit('log', {
                provider: 'Marpico',
                message,
                level,
                timestamp,
                metadata
            });
        }
    }

    /**
     * Logs memory usage with context
     * @param {string} context - Context description
     */
    logMemoryUsage(context = '') {
        const used = process.memoryUsage();
        const metrics = {
            heapUsedMB: Math.round(used.heapUsed / 1024 / 1024 * 100) / 100,
            heapTotalMB: Math.round(used.heapTotal / 1024 / 1024 * 100) / 100,
            rssMB: Math.round(used.rss / 1024 / 1024 * 100) / 100,
            externalMB: Math.round(used.external / 1024 / 1024 * 100) / 100
        };
        
        this.log(
            `Memory ${context}: Heap ${metrics.heapUsedMB}MB/${metrics.heapTotalMB}MB, RSS ${metrics.rssMB}MB`,
            CONFIG.LOGGING.LEVELS.DEBUG,
            metrics
        );
    }

    /**
     * Forces garbage collection if available
     */
    forceGarbageCollection() {
        if (global.gc) {
            const before = process.memoryUsage().heapUsed;
            global.gc();
            const after = process.memoryUsage().heapUsed;
            const freed = Math.round((before - after) / 1024 / 1024 * 100) / 100;
            this.log(`Garbage collection freed ${freed}MB`, CONFIG.LOGGING.LEVELS.DEBUG);
        }
    }

    /**
     * Filters and normalizes image URLs
     * @param {Array} rawImages - Raw image URLs
     * @returns {Array} Normalized unique image URLs
     */
    filterAndNormalizeImages(rawImages) {
        if (!Array.isArray(rawImages)) {
            return [];
        }
        
        const uniqueImages = new Set();
        
        for (const imgUrl of rawImages) {
            if (this.isValidImageUrl(imgUrl)) {
                uniqueImages.add(imgUrl.trim());
            }
        }
        
        return Array.from(uniqueImages);
    }

    /**
     * Validates if a URL is a valid image URL
     * @param {string} url - URL to validate
     * @returns {boolean} True if valid
     */
    isValidImageUrl(url) {
        if (!url || typeof url !== 'string') {
            return false;
        }
        
        try {
            const urlObj = new URL(url);
            return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
        } catch {
            return false;
        }
    }

    /**
     * Transforms raw product data to canonical format
     * @param {Object} productInfo - Raw product information
     * @param {Array} materials - Product materials/variations
     * @returns {Object} Transformed product data
     */
    transform(productInfo, materials) {
        const canonicalProduct = {
            reference: productInfo.familia,
            title: productInfo.descripcion_comercial || productInfo.familia || 'Sin título',
            description: productInfo.descripcion_larga || productInfo.descripcion_comercial || '',
            warehouse: 'Marpico',
            image_count: 0,
            image_files: [],
            metadata: {
                lastSync: new Date().toISOString()
            }
        };

        // Process variations and pricing
        if (Array.isArray(materials) && materials.length > 0) {
            const { variations, price } = this.processMaterials(materials);
            
            if (Object.keys(variations).length > 0) {
                canonicalProduct.variations = variations;
                canonicalProduct.price = price;
            }
        }

        // Extract category hierarchy
        const categoryNames = this.extractCategories(productInfo);

        return {
            canonicalProduct,
            rawImages: productInfo.imagenes || [],
            categoryNames
        };
    }

    /**
     * Processes materials to extract variations and pricing
     * @param {Array} materials - Product materials
     * @returns {Object} Variations and price
     */
    processMaterials(materials) {
        const aggregatedVariations = {};
        let firstPrice = null;
        
        for (const material of materials) {
            const key = (material.color_nombre || material.variedad || '').trim();
            
            if (key) {
                const stock = this.extractStock(material);
                aggregatedVariations[key] = stock;
                
                if (firstPrice === null && material.precio) {
                    firstPrice = material.precio;
                }
            }
        }
        
        return {
            variations: aggregatedVariations,
            price: { "Precio": String(firstPrice || "0") }
        };
    }

    /**
     * Extracts stock quantity from material
     * @param {Object} material - Material object
     * @returns {number} Stock quantity
     */
    extractStock(material) {
        if (!Array.isArray(material.inventario_almacen) || material.inventario_almacen.length === 0) {
            return 0;
        }
        
        const cantidad = material.inventario_almacen[0].cantidad;
        return parseInt(cantidad, 10) || 0;
    }

    /**
     * Extracts category hierarchy from product info
     * @param {Object} productInfo - Product information
     * @returns {Array} Category names
     */
    extractCategories(productInfo) {
        const categoryNames = [];
        
        for (let i = 1; i <= 3; i++) {
            const subcategory = productInfo[`subcategoria_${i}`];
            if (subcategory?.nombre) {
                categoryNames.push(subcategory.nombre);
            }
        }
        
        return categoryNames;
    }

    /**
     * Processes images for a product
     * @param {Array} imageUrls - Image URLs to process
     * @param {string} reference - Product reference
     * @returns {Promise<Array>} Processed image file names
     */
    async processImages(imageUrls, reference) {
        const processedImageFiles = [];
        const maxImages = Math.min(imageUrls.length, CONFIG.PROCESSING.MAX_IMAGES_PER_PRODUCT);
        
        for (let i = 0; i < maxImages; i++) {
            try {
                const fileName = await Promise.race([
                    ImageService.processAndUploadFromUrl(imageUrls[i], reference),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('Image processing timeout')), 
                        CONFIG.PROCESSING.IMAGE_TIMEOUT)
                    )
                ]);
                
                if (fileName) {
                    processedImageFiles.push(fileName);
                }
            } catch (imageError) {
                this.log(
                    `Failed to process image ${i + 1}/${maxImages}`,
                    CONFIG.LOGGING.LEVELS.WARN,
                    { url: imageUrls[i], error: imageError.message }
                );
            }
        }
        
        return processedImageFiles;
    }

    /**
     * Processes a single product
     * @param {Object} productInfo - Product information
     * @param {number} index - Product index
     * @param {number} total - Total products
     * @returns {Promise<boolean>} Success status
     */
    async processSingleProduct(productInfo, index, total) {
        if (!productInfo.familia) {
            this.log(`Skipping product ${index}/${total}: missing reference`, CONFIG.LOGGING.LEVELS.WARN);
            this.summary.skipped++;
            return false;
        }

        try {
            this.log(`Processing product ${index}/${total}: ${productInfo.familia}`);
            
            // Fetch product details
            const detailUrl = `${CONFIG.API.ENDPOINTS.PRODUCT_DETAIL}?producto=${productInfo.familia}`;
            const detailResponse = await this.axiosInstance.get(detailUrl);
            const materials = detailResponse.data[0]?.materiales;

            // Transform product data
            const { canonicalProduct, rawImages, categoryNames } = this.transform(productInfo, materials);
            
            // Process images
            const validImages = this.filterAndNormalizeImages(rawImages);
            if (validImages.length > 0) {
                const processedImageFiles = await this.processImages(validImages, canonicalProduct.reference);
                canonicalProduct.image_files = processedImageFiles;
                canonicalProduct.image_count = processedImageFiles.length;
            }

            // Persist product
            const unmappedCategories = new Set();
            const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                this.providerName,
                canonicalProduct,
                categoryNames,
                this.taxonomyCache,
                unmappedCategories
            );

            // Update summary
            if (state === 'created') {
                this.summary.created++;
            } else {
                this.summary.updated++;
            }

            // Log unmapped categories
            if (unmappedCategories.size > 0) {
                this.log(
                    `Unmapped categories for ${productInfo.familia}`,
                    CONFIG.LOGGING.LEVELS.WARN,
                    { categories: Array.from(unmappedCategories) }
                );
            }

            this.log(
                `${state === 'created' ? 'Created' : 'Updated'}: ${canonicalProduct.reference}`,
                CONFIG.LOGGING.LEVELS.INFO
            );

            return true;
            
        } catch (error) {
            this.handleProductError(productInfo.familia, error);
            return false;
        }
    }

    /**
     * Handles errors during product processing
     * @param {string} reference - Product reference
     * @param {Error} error - Error object
     */
    handleProductError(reference, error) {
        this.summary.errors++;
        
        const errorDetail = {
            reference,
            error: error.message,
            timestamp: new Date().toISOString()
        };
        
        if (error.response) {
            errorDetail.statusCode = error.response.status;
            errorDetail.statusText = error.response.statusText;
        }
        
        this.summary.errorDetails.push(errorDetail);
        
        this.log(
            `Error processing product ${reference}`,
            CONFIG.LOGGING.LEVELS.ERROR,
            errorDetail
        );
    }

    /**
     * Processes a batch of products
     * @param {Array} products - Products array
     * @param {number} startIndex - Start index
     * @param {number} batchSize - Batch size
     * @returns {Promise<number>} Next index to process
     */
    async processProductBatch(products, startIndex, batchSize) {
        const endIndex = Math.min(startIndex + batchSize, products.length);
        const batch = products.slice(startIndex, endIndex);
        
        this.log(`Processing batch ${startIndex + 1}-${endIndex} of ${products.length}`);
        this.logMemoryUsage('before batch');

        for (let i = 0; i < batch.length; i++) {
            const productInfo = batch[i];
            const globalIndex = startIndex + i + 1;
            
            await this.processSingleProduct(productInfo, globalIndex, products.length);

            // Periodic garbage collection
            if (globalIndex % CONFIG.PROCESSING.GC_INTERVAL === 0) {
                this.forceGarbageCollection();
                this.logMemoryUsage(`after ${globalIndex} products`);
            }

            // Emit progress update
            if (this.socket) {
                this.socket.emit('progress', {
                    provider: 'Marpico',
                    current: globalIndex,
                    total: products.length,
                    percentage: Math.round((globalIndex / products.length) * 100)
                });
            }
        }

        this.logMemoryUsage('after batch');
        return endIndex;
    }

    /**
     * Fetches product list from API
     * @returns {Promise<Array>} Products array
     */
    async fetchProductList() {
        const listUrl = CONFIG.API.ENDPOINTS.PRODUCTS;
        this.log(`Fetching product list from: ${listUrl}`);
        
        const response = await this.axiosInstance.get(listUrl);
        
        if (!response.data || !Array.isArray(response.data.results)) {
            throw new Error('Invalid API response: results array not found');
        }
        
        return response.data.results;
    }

    /**
     * Main synchronization method
     * @returns {Promise<Object>} Synchronization summary
     */
    async synchronize() {
        this.log('Starting FULL synchronization with memory optimization...');
        this.summary.startTime = new Date();
        
        try {
            this.logMemoryUsage('start');
            
            // Fetch product list
            const productsList = await this.fetchProductList();
            this.log(`Found ${productsList.length} products to process`);
            this.logMemoryUsage('after fetching product list');
            
            // Process products in batches
            let processedCount = 0;
            const batchSize = CONFIG.PROCESSING.BATCH_SIZE;
            
            while (processedCount < productsList.length) {
                try {
                    processedCount = await this.processProductBatch(
                        productsList,
                        processedCount,
                        batchSize
                    );
                    
                    // Delay between batches for cleanup
                    if (processedCount < productsList.length) {
                        await this.delay(CONFIG.PROCESSING.BATCH_DELAY);
                    }
                } catch (batchError) {
                    this.log(
                        `Batch error at index ${processedCount}`,
                        CONFIG.LOGGING.LEVELS.ERROR,
                        { error: batchError.message }
                    );
                    
                    this.summary.errors++;
                    this.summary.errorDetails.push({
                        provider: 'Marpico',
                        error: `Batch error at ${processedCount}: ${batchError.message}`,
                        timestamp: new Date().toISOString()
                    });
                    
                    // Continue with next batch
                    processedCount += batchSize;
                }
            }
            
        } catch (error) {
            this.handleFatalError(error);
        } finally {
            this.finalizeSynchronization();
        }
        
        return this.summary;
    }

    /**
     * Handles fatal errors during synchronization
     * @param {Error} error - Error object
     */
    handleFatalError(error) {
        const errorMessage = error.response 
            ? `${error.response.status}: ${error.response.statusText}` 
            : error.message;
            
        this.log(
            `FATAL: Synchronization failed`,
            CONFIG.LOGGING.LEVELS.ERROR,
            { error: errorMessage }
        );
        
        this.summary.errors++;
        this.summary.errorDetails.push({
            provider: 'Marpico',
            error: `Fatal error: ${errorMessage}`,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Finalizes synchronization and emits summary
     */
    finalizeSynchronization() {
        this.summary.endTime = new Date();
        this.summary.duration = this.summary.endTime - this.summary.startTime;
        
        this.log('Synchronization completed');
        this.logMemoryUsage('end');
        
        const summaryMessage = `Summary: ${this.summary.created} created, ${this.summary.updated} updated, ` +
                              `${this.summary.errors} errors, ${this.summary.skipped} skipped, ` +
                              `Duration: ${Math.round(this.summary.duration / 1000)}s`;
        
        this.log(summaryMessage);
        
        if (this.socket) {
            this.socket.emit('summary', this.summary);
        }
    }

    /**
     * Utility method for delays
     * @param {number} ms - Milliseconds to delay
     * @returns {Promise} Promise that resolves after delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Cleanup method to be called when adapter is no longer needed
     */
    cleanup() {
        this.taxonomyCache.clear();
        this.forceGarbageCollection();
        this.log('Adapter cleanup completed');
    }
}

module.exports = MarpicoAdapter;