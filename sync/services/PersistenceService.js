/**
 * @file PersistenceService.js
 * @description A service class for handling all database interactions 
 * (create, update) for products and their taxonomies during synchronization.
 * This service acts as an abstraction layer over Sequelize models.
 */

const { Product, Category, Subcategory, ProductCategory, ProductSubcategory } = require('../../models/associations');
const { Op } = require('sequelize');
const slugify = require('slugify');

class PersistenceService {

    /**
     * Finds or creates product categories and subcategories based on names provided by the provider.
     * Caches results for the duration of the sync to avoid redundant DB queries.
     * @private
     * @param {string[]} categoryNames - An array of category names from the provider.
     * @param {Map<string, number>} cache - A Map to cache found category IDs.
     * @returns {Promise<{categoryIds: number[], subcategoryIds: number[]}>}
     */
    static async _findOrCreateTaxonomy(categoryNames, cache) {
        if (!categoryNames || categoryNames.length === 0) {
            return { categoryIds: [], subcategoryIds: [] };
        }

        const categoryIds = [];
        const subcategoryIds = [];

        for (const name of categoryNames) {
            const normalizedName = name.toLowerCase().trim();
            
            if (cache.has(normalizedName)) {
                categoryIds.push(cache.get(normalizedName));
                continue;
            }

            // We assume a simple mapping for now. This can be made more complex.
            // Let's find a category or subcategory that matches the name.
            const category = await Category.findOne({ where: { name: { [Op.iLike]: name } } });
            
            if (category) {
                categoryIds.push(category.id);
                cache.set(normalizedName, category.id);
            } else {
                const subcategory = await Subcategory.findOne({ where: { name: { [Op.iLike]: name } } });
                if (subcategory) {
                    subcategoryIds.push(subcategory.id);
                    // Also associate with its parent category
                    if (subcategory.categoryId && !categoryIds.includes(subcategory.categoryId)) {
                        categoryIds.push(subcategory.categoryId);
                    }
                }
            }
        }
        return { categoryIds: [...new Set(categoryIds)], subcategoryIds: [...new Set(subcategoryIds)] };
    }

    /**
     * Finds a product by its unique reference or creates it if it doesn't exist.
     * Then, it updates the product with the provided data and associates its taxonomies.
     * 
     * @param {object} canonicalProduct - The product data in our standard internal format.
     * @param {string[]} categoryNames - An array of category/subcategory names from the provider.
     * @param {Map<string, number>} taxonomyCache - A Map object to cache category lookups.
     * @returns {Promise<{product: Instance, state: 'created'|'updated'}>}
     */
    static async findOrCreateAndUpdateProduct(canonicalProduct, categoryNames, taxonomyCache) {
        if (!canonicalProduct.reference) {
            throw new Error('Product reference is required for persistence.');
        }

        // Add a slug to the product if it doesn't have one
        if (!canonicalProduct.slug) {
            canonicalProduct.slug = slugify(canonicalProduct.title, { lower: true, strict: true });
        }
        
        const [product, created] = await Product.findOrCreate({
            where: { reference: canonicalProduct.reference },
            defaults: canonicalProduct,
        });

        if (!created) {
            await product.update(canonicalProduct);
        }

        // Handle category and subcategory associations
        const { categoryIds, subcategoryIds } = await this._findOrCreateTaxonomy(categoryNames, taxonomyCache);
        
        if (categoryIds.length > 0) {
            await product.setCategories(categoryIds);
        }
        if (subcategoryIds.length > 0) {
            await product.setSubcategories(subcategoryIds);
        }

        return {
            product,
            state: created ? 'created' : 'updated',
        };
    }
}

module.exports = PersistenceService;