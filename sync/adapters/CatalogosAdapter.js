/**
 * @file CatalogosAdapter.js
 * @description Adapter for Catalogos Promocionales API integration
 * @version 2.0.0
 */

const axios = require('axios');
const { Op } = require('sequelize');
const PersistenceService = require('../services/PersistenceService');
const ImageService = require('../services/ImageService');
const { Product, Category, Subcategory, ProductCategory, ProductSubcategory } = require('../../models/associations');
const categoryMap = require('../mappings/catalogos_category_map.json');

// Configuration constants
const CONFIG = {
    API: {
        BASE_URL: 'https://api.cataprom.com/rest',
        ENDPOINTS: {
            CATEGORIES: '/categorias',
            PRODUCTS_BY_CATEGORY: '/categorias/{id}/productos',
            PRODUCT_BY_REF: '/productos/{referencia}',
            PRODUCT_BY_ID: '/productos/{id}',
            STOCK_BY_REF: '/stock/{referencia}'
        },
        TIMEOUT: 30000,
        RETRY_ATTEMPTS: 3,
        RETRY_DELAY: 1000
    },
    PROCESSING: {
        BATCH_SIZE: 10,
        MAX_IMAGES_PER_PRODUCT: 5,
        IMAGE_TIMEOUT: 15000,
        BATCH_DELAY: 2000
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
 * CatalogosAdapter - Handles synchronization with Catalogos Promocionales API
 */
class CatalogosAdapter {
    /**
     * @param {Object} socket - Socket.io instance for real-time updates
     */
    constructor(socket) {
        this.socket = socket;
        this.providerName = 'catalogos';
        this.taxonomyCache = new Map();
        
        // Initialize summary
        this.initializeSummary();
        
        // Configure axios instance with Fixie proxy
        this.axiosInstance = this.createAxiosInstance();
    }

    /**
     * Initializes the summary object
     */
    initializeSummary() {
        this.summary = {
            provider: 'Catalogos Promocionales',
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
     * Creates configured axios instance with Fixie proxy
     * @returns {Object} Axios instance
     */
    createAxiosInstance() {
        const instance = axios.create({
            baseURL: CONFIG.API.BASE_URL,
            timeout: CONFIG.API.TIMEOUT,
            proxy: {
                protocol: 'http',
                host: 'velodrome.usefixie.com',
                port: 80,
                auth: {
                    username: 'fixie',
                    password: 'q2YY3rLKRgQtngg'
                }
            },
            httpsAgent: new (require('https').Agent)({
                rejectUnauthorized: false
            })
        });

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
     * @param {string} level - Log level
     * @param {Object} metadata - Additional metadata
     */
    log(message, level = CONFIG.LOGGING.LEVELS.INFO, metadata = {}) {
        const timestamp = new Date().toISOString();
        const fullMessage = `[${timestamp}] [Catalogos] ${message}`;
        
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
        
        if (this.socket) {
            this.socket.emit('log', {
                provider: 'Catalogos Promocionales',
                message,
                level,
                timestamp,
                metadata
            });
        }
    }

    /**
     * Cleans HTML content and truncates text
     * @param {string} text - Text to clean
     * @param {number} maxLength - Maximum length
     * @returns {string} Cleaned text
     */
    cleanText(text, maxLength = 255) {
        if (!text) return '';
        
        return text
            .replace(/<[^>]*>/g, '') // Remove HTML tags
            .replace(/&[a-zA-Z0-9#]+;/g, ' ') // Remove HTML entities
            .replace(/\s+/g, ' ') // Normalize spaces
            .trim()
            .substring(0, maxLength);
    }

    /**
     * Generates product title from description and reference (improved logic)
     * @param {Object} productData - Product data
     * @param {string} categoryName - Category name for fallback
     * @returns {string} Generated title
     */
    generateTitle(productData, categoryName = '') {
        const reference = productData.referencia || 'UNKNOWN';
        const description = productData.descripcionProducto || '';
        
        if (!description || !reference) {
            return reference || 'Sin título';
        }

        // Clean description and extract keywords
        const cleanDesc = description
            .replace(/<[^>]*>/g, '') // Remove HTML tags
            .replace(/&[a-zA-Z0-9#]+;/g, ' ') // Remove HTML entities
            .replace(/\s+/g, ' ') // Normalize whitespace
            .trim();

        // Extract meaningful words (exclude common words)
        const commonWords = ['con', 'de', 'la', 'el', 'en', 'para', 'por', 'del', 'las', 'los', 'un', 'una', 'y', 'o', 'a', 'cm', 'mm', 'pulgadas', 'medidas', 'marca', 'screen', 'complejo'];
        
        const words = cleanDesc
            .toLowerCase()
            .split(/\s+/)
            .filter(word => 
                word.length > 2 && 
                !commonWords.includes(word) &&
                !/^\d+$/.test(word) // Exclude pure numbers
            )
            .slice(0, 3); // Take first 3 meaningful words

        // Capitalize first letter of each word
        const capitalizedWords = words.map(word => 
            word.charAt(0).toUpperCase() + word.slice(1)
        );

        // Combine reference with keywords
        if (capitalizedWords.length > 0) {
            return `${reference} ${capitalizedWords.join(' ')}`;
        }
        
        return reference;
    }

    /**
     * Maps category name to internal taxonomy using category map
     * @param {string} categoryName - Category name from API
     * @returns {Object} Mapped category with targetCategory and targetSubcategory
     */
    mapCategory(categoryName) {
        if (!categoryName) {
            return { targetCategory: 'NUEVOS PRODUCTOS', targetSubcategory: 'Todos' };
        }

        // Try exact match first
        if (categoryMap[categoryName]) {
            return categoryMap[categoryName];
        }

        // Try case-insensitive match
        const lowerCategoryName = categoryName.toLowerCase();
        for (const [key, value] of Object.entries(categoryMap)) {
            if (key.toLowerCase() === lowerCategoryName) {
                return value;
            }
        }

        // Try partial match
        for (const [key, value] of Object.entries(categoryMap)) {
            if (key.toLowerCase().includes(lowerCategoryName) || lowerCategoryName.includes(key.toLowerCase())) {
                return value;
            }
        }

        // Default fallback
        this.log(`No category mapping found for: ${categoryName}`, CONFIG.LOGGING.LEVELS.WARN);
        return { targetCategory: 'NUEVOS PRODUCTOS', targetSubcategory: 'Todos' };
    }

    /**
     * Fetches all categories from API
     * @returns {Promise<Array>} Categories array
     */
    async fetchCategories() {
        try {
            this.log('Fetching categories from API...');
            const response = await this.axiosInstance.get(CONFIG.API.ENDPOINTS.CATEGORIES);
            
            if (response.data.hayError) {
                throw new Error(`API Error: ${response.data.mensajeError}`);
            }

            const categories = response.data.resultado;
            this.log(`Found ${categories.length} categories`);
            return categories;
        } catch (error) {
            this.log(`Error fetching categories: ${error.message}`, CONFIG.LOGGING.LEVELS.ERROR);
            throw error;
        }
    }

    /**
     * Fetches products for a specific category
     * @param {number} categoryId - Category ID
     * @returns {Promise<Array>} Products array
     */
    async fetchProductsByCategory(categoryId) {
        try {
            const endpoint = CONFIG.API.ENDPOINTS.PRODUCTS_BY_CATEGORY.replace('{id}', categoryId);
            this.log(`Fetching products for category ${categoryId}...`);
            
            const response = await this.axiosInstance.get(endpoint);
            
            if (response.data.hayError) {
                this.log(`API Error for category ${categoryId}: ${response.data.mensajeError}`, CONFIG.LOGGING.LEVELS.WARN);
                return [];
            }

            const products = response.data.resultado || [];
            this.log(`Found ${products.length} products in category ${categoryId}`);
            return products;
        } catch (error) {
            this.log(`Error fetching products for category ${categoryId}: ${error.message}`, CONFIG.LOGGING.LEVELS.WARN);
            return [];
        }
    }

    /**
     * Fetches detailed product information by ID
     * @param {number} productId - Product ID
     * @returns {Promise<Object|null>} Product details or null
     */
    async fetchProductDetails(productId) {
        try {
            const endpoint = CONFIG.API.ENDPOINTS.PRODUCT_BY_ID.replace('{id}', productId);
            const response = await this.axiosInstance.get(endpoint);
            
            if (response.data.hayError) {
                this.log(`API Error for product ${productId}: ${response.data.mensajeError}`, CONFIG.LOGGING.LEVELS.WARN);
                return null;
            }

            return response.data.resultado;
        } catch (error) {
            this.log(`Error fetching product details for ${productId}: ${error.message}`, CONFIG.LOGGING.LEVELS.WARN);
            return null;
        }
    }

    /**
     * Fetches stock information for a product
     * @param {string} reference - Product reference
     * @returns {Promise<Array>} Stock array
     */
    async fetchStockByReference(reference) {
        try {
            const endpoint = CONFIG.API.ENDPOINTS.STOCK_BY_REF.replace('{referencia}', reference);
            this.log(`Fetching stock for reference: ${reference}`);
            
            const response = await this.axiosInstance.get(endpoint);
            
            if (response.data.hayError) {
                this.log(`API Error for stock ${reference}: ${response.data.mensajeError}`, CONFIG.LOGGING.LEVELS.WARN);
                return [];
            }

            const stock = response.data.resultado || [];
            this.log(`Found ${stock.length} stock entries for ${reference}`);
            return stock;
        } catch (error) {
            this.log(`Error fetching stock for ${reference}: ${error.message}`, CONFIG.LOGGING.LEVELS.WARN);
            return [];
        }
    }

    /**
     * Transforms raw product data to canonical format
     * @param {Object} productData - Raw product data
     * @param {Object} productDetails - Detailed product information
     * @param {Object} stockData - Stock information
     * @param {string} categoryName - Category name for mapping
     * @returns {Object} Transformed product data
     */
    transform(productData, productDetails = null, stockData = null, categoryName = '') {
        const details = productDetails || productData;
        
        // Generate title using improved logic
        const title = this.generateTitle(details, categoryName);
        
        const canonicalProduct = {
            reference: details.referencia || productData.referencia || 'UNKNOWN',
            title: this.cleanText(title, 255),
            description: this.cleanText(details.descripcionProducto || '', 1000),
            warehouse: 'Catalogos Promocionales',
            image_count: 0,
            image_files: [],
            price: this.extractPricing(details),
            variations: this.extractVariations(details, stockData)
        };

        // Map category using category map
        const categoryMapping = this.mapCategory(categoryName);

        // Extract image URLs
        const imageUrls = this.extractImageUrls(details);

        return {
            canonicalProduct,
            rawImages: imageUrls,
            categoryMapping
        };
    }

    /**
     * Extracts pricing information from product data
     * @param {Object} productData - Product data
     * @returns {Object} Pricing object
     */
    extractPricing(productData) {
        const pricing = {};
        
        // Extract up to 5 price levels
        for (let i = 1; i <= 5; i++) {
            const priceKey = `precio${i}`;
            const descKey = `descripcionPrecio${i}`;
            
            if (productData[priceKey] && productData[priceKey] !== -1) {
                const priceValue = productData[priceKey];
                const description = productData[descKey] || `Precio ${i}`;
                pricing[description] = String(priceValue);
            }
        }
        
        // If no pricing found, use resumen as fallback
        if (Object.keys(pricing).length === 0 && productData.resumen) {
            const cleanPrice = productData.resumen.replace('$', '').replace(',', '');
            pricing["Precio"] = cleanPrice;
        }
        
        return Object.keys(pricing).length > 0 ? pricing : { "Precio": "0" };
    }

    /**
     * Extracts variations from product data and stock
     * @param {Object} productData - Product data
     * @param {Object} stockData - Stock data
     * @returns {Object} Variations object
     */
    extractVariations(productData, stockData) {
        const variations = {};
        
        // If we have stock data, use it for variations
        if (stockData && Array.isArray(stockData)) {
            for (const stockItem of stockData) {
                if (stockItem.color && stockItem.totalDisponible) {
                    variations[stockItem.color] = parseInt(stockItem.totalDisponible, 10) || 0;
                }
            }
        }
        
        // If no stock data, use totalDisponible if available
        if (Object.keys(variations).length === 0 && productData.totalDisponible) {
            variations["Disponible"] = parseInt(productData.totalDisponible, 10) || 0;
        }
        
        return variations;
    }

    /**
     * Extracts image URLs from product data
     * @param {Object} productData - Product data
     * @returns {Array} Image URLs
     */
    extractImageUrls(productData) {
        const imageUrls = [];
        
        if (productData.id) {
            // Construct image URL based on product ID
            const imageUrl = `https://catalogospromocionales.com/images/productos/${productData.id}.jpg`;
            imageUrls.push(imageUrl);
        }
        
        return imageUrls;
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
     * Updates product categories in database
     * @param {Object} product - Product object
     * @param {Object} categoryMapping - Category mapping result
     * @returns {Promise<boolean>} Success status
     */
    async updateProductCategories(product, categoryMapping) {
        try {
            const targetCat = (categoryMapping.targetCategory || '').trim();
            if (!targetCat) {
                this.log('updateProductCategories: sin targetCategory', CONFIG.LOGGING.LEVELS.WARN);
                return false;
            }

            const category = await Category.findOne({
                where: { name: { [Op.iLike]: targetCat } },
            });

            if (!category) {
                this.log(`Categoría del sitio no encontrada (iLike): "${categoryMapping.targetCategory}"`, CONFIG.LOGGING.LEVELS.WARN);
                return false;
            }

            let subcategory = null;
            const targetSub = (categoryMapping.targetSubcategory || '').trim();
            if (targetSub) {
                subcategory = await Subcategory.findOne({
                    where: {
                        categoryId: category.id,
                        name: { [Op.iLike]: targetSub },
                    },
                });
                if (!subcategory) {
                    this.log(
                        `Subcategoría "${categoryMapping.targetSubcategory}" no encontrada bajo "${category.name}"; se asigna solo la categoría.`,
                        CONFIG.LOGGING.LEVELS.WARN
                    );
                }
            }

            await ProductCategory.destroy({ where: { ProductId: product.id } });
            await ProductSubcategory.destroy({ where: { ProductId: product.id } });

            await ProductCategory.create({
                ProductId: product.id,
                CategoryId: category.id,
            });

            if (subcategory) {
                await ProductSubcategory.create({
                    ProductId: product.id,
                    SubcategoryId: subcategory.id,
                });
            }

            return true;
        } catch (error) {
            this.log(`Error updating categories: ${error.message}`, CONFIG.LOGGING.LEVELS.ERROR);
            return false;
        }
    }

    /**
     * Processes a single product
     * @param {Object} productData - Product data
     * @param {Object} productDetails - Product details
     * @param {Object} stockData - Stock data
     * @param {string} categoryName - Category name
     * @param {number} index - Product index
     * @param {number} total - Total products
     * @returns {Promise<boolean>} Success status
     */
    async processSingleProduct(productData, productDetails, stockData, categoryName, index, total) {
        if (!productData.referencia) {
            this.log(`Skipping product ${index}/${total}: missing reference`, CONFIG.LOGGING.LEVELS.WARN);
            this.summary.skipped++;
            return false;
        }

        try {
            this.log(`Processing product ${index}/${total}: ${productData.referencia}`);
            
            // Transform product data
            const { canonicalProduct, rawImages, categoryMapping } = this.transform(productData, productDetails, stockData, categoryName);
            
            // Process images
            if (rawImages.length > 0) {
                const processedImageFiles = await this.processImages(rawImages, canonicalProduct.reference);
                canonicalProduct.image_files = processedImageFiles;
                canonicalProduct.image_count = processedImageFiles.length;
            }

            // Check if product exists
            const existingProduct = await Product.findOne({
                where: { 
                    reference: canonicalProduct.reference,
                    warehouse: 'Catalogos Promocionales'
                }
            });

            if (existingProduct) {
                await existingProduct.update({
                    price: canonicalProduct.price,
                    variations: canonicalProduct.variations 
                });
                
                await this.updateProductCategories(existingProduct, categoryMapping);
                
                this.summary.updated++;
                this.log(`Updated: ${canonicalProduct.reference} - ${canonicalProduct.title}`, CONFIG.LOGGING.LEVELS.INFO);
            } else {
                const unmappedCategories = new Set();
                // Clave de mapeo = nombre de categoría que envía Catalogos (API), no el nombre ya traducido
                const { state } = await PersistenceService.findOrCreateAndUpdateProduct(
                    this.providerName,
                    canonicalProduct,
                    [categoryName],
                    this.taxonomyCache,
                    unmappedCategories
                );
                
                if (state === 'created') {
                    this.summary.created++;
                } else {
                    this.summary.updated++;
                }

                if (unmappedCategories.size > 0) {
                    this.log(
                        `WARN [${canonicalProduct.reference}] categoría API sin mapeo o taxonomía inexistente: [${[...unmappedCategories].join(', ')}]`,
                        CONFIG.LOGGING.LEVELS.WARN
                    );
                }

                this.log(`Created: ${canonicalProduct.reference} - ${canonicalProduct.title}`, CONFIG.LOGGING.LEVELS.INFO);
            }

            return true;
            
        } catch (error) {
            this.handleProductError(productData.referencia, error);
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
     * Main synchronization method
     * @returns {Promise<Object>} Synchronization summary
     */
    async synchronize() {
        this.log('Starting synchronization with Catalogos Promocionales...');
        this.summary.startTime = new Date();
        
        try {
            // Fetch all categories
            const categories = await this.fetchCategories();
            
            // Process products by category
            let totalProcessed = 0;
            
            for (const category of categories) {
                this.log(`Processing category: ${category.nombre} (ID: ${category.id})`);
                
                // Fetch products for this category
                const products = await this.fetchProductsByCategory(category.id);
                
                // Process products in batches
                for (let i = 0; i < products.length; i += CONFIG.PROCESSING.BATCH_SIZE) {
                    const batch = products.slice(i, i + CONFIG.PROCESSING.BATCH_SIZE);
                    
                    for (let j = 0; j < batch.length; j++) {
                        const productData = batch[j];
                        const globalIndex = totalProcessed + j + 1;
                        
                        try {
                            // Fetch detailed product information
                            const productDetails = await this.fetchProductDetails(productData.id);
                            
                            // Fetch stock information
                            const stockData = await this.fetchStockByReference(productData.referencia);
                            
                            await this.processSingleProduct(
                                productData, 
                                productDetails, 
                                stockData, 
                                category.nombre, 
                                globalIndex, 
                                products.length
                            );
                            
                            // Emit progress update
                            if (this.socket) {
                                this.socket.emit('progress', {
                                    provider: 'Catalogos Promocionales',
                                    current: globalIndex,
                                    total: products.length,
                                    percentage: Math.round((globalIndex / products.length) * 100)
                                });
                            }
                        } catch (productError) {
                            this.log(`Error processing product ${productData.referencia}: ${productError.message}`, CONFIG.LOGGING.LEVELS.ERROR);
                            this.summary.errors++;
                            
                            // Pause for 5 seconds on error to avoid API rate limits
                            this.log('Pausing for 5 seconds due to error...', CONFIG.LOGGING.LEVELS.WARN);
                            await this.delay(5000);
                            
                            // Continue with next product
                            continue;
                        }
                    }
                    
                    totalProcessed += batch.length;
                    
                    // Delay between batches
                    if (i + CONFIG.PROCESSING.BATCH_SIZE < products.length) {
                        await this.delay(CONFIG.PROCESSING.BATCH_DELAY);
                    }
                }
            }
            
        } catch (error) {
            this.handleFatalError(error);
            // Pause for 10 seconds on fatal error
            this.log('Fatal error occurred. Pausing for 10 seconds...', CONFIG.LOGGING.LEVELS.ERROR);
            await this.delay(10000);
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
            provider: 'Catalogos Promocionales',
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
}

module.exports = CatalogosAdapter;