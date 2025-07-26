/**
 * @file PersistenceService.js
 * @description A generic service that handles DB interactions for product synchronization.
 * It is completely provider-agnostic and relies on receiving a standardized "canonical" product object.
 */

const { Product, Category, Subcategory } = require('../../models/associations');
const { Op } = require('sequelize');
const slugify = require('slugify');
const fs = require('fs');
const path = require('path');

class PersistenceService {

    static _loadMappingFile(providerName) {
        const mapPath = path.join(__dirname, `../mappings/${providerName.toLowerCase()}_category_map.json`);
        try {
            if (fs.existsSync(mapPath)) {
                return JSON.parse(fs.readFileSync(mapPath, 'utf8'));
            }
        } catch (e) {
            throw new Error(`Could not read or parse mapping file for provider: ${providerName}. Error: ${e.message}`);
        }
        throw new Error(`Mapping file not found for provider: ${providerName} at ${mapPath}`);
    }

    static async _mapTaxonomies(categoryNames, mapping, cache, unmappedLog) {
        const categoryIds = new Set();
        const subcategoryIds = new Set();

        for (const providerCategoryName of categoryNames) {
            const mapEntry = mapping[providerCategoryName];
            if (!mapEntry || !mapEntry.targetCategory) {
                unmappedLog.add(providerCategoryName);
                continue;
            }
            const targetCategoryName = mapEntry.targetCategory;
            if (cache.has(targetCategoryName)) {
                categoryIds.add(cache.get(targetCategoryName));
            } else {
                const category = await Category.findOne({ where: { name: { [Op.iLike]: targetCategoryName } } });
                if (category) {
                    categoryIds.add(category.id);
                    cache.set(targetCategoryName, category.id);
                } else {
                    unmappedLog.add(`'${providerCategoryName}' maps to non-existent Category '${targetCategoryName}'`);
                }
            }
            if (mapEntry.targetSubcategory) {
                const targetSubcategoryName = mapEntry.targetSubcategory;
                const subCacheKey = `${targetCategoryName}_${targetSubcategoryName}`;
                if (cache.has(subCacheKey)) {
                    subcategoryIds.add(cache.get(subCacheKey));
                } else {
                    const subcategory = await Subcategory.findOne({ where: { name: { [Op.iLike]: targetSubcategoryName } } });
                    if (subcategory) {
                        subcategoryIds.add(subcategory.id);
                        cache.set(subCacheKey, subcategory.id);
                    } else {
                        unmappedLog.add(`'${providerCategoryName}' maps to non-existent Subcategory '${targetSubcategoryName}'`);
                    }
                }
            }
        }
        return { categoryIds: [...categoryIds], subcategoryIds: [...subcategoryIds] };
    }
    
    static async findOrCreateAndUpdateProduct(providerName, canonicalProduct, categoryNames, taxonomyCache, unmappedLog) {
        if (!canonicalProduct.reference) throw new Error('Product reference is required for persistence.');

        const mapping = this._loadMappingFile(providerName);
        if (!canonicalProduct.slug) {
            canonicalProduct.slug = slugify(canonicalProduct.title, { lower: true, strict: true });
        }
        
        const [product, created] = await Product.findOrCreate({
            where: { reference: canonicalProduct.reference },
            defaults: canonicalProduct,
        });

        if (!created) {
            // GENERIC UPDATE LOGIC: For any existing product from any provider,
            // we update these dynamic fields.
            await product.update({
                title: canonicalProduct.title,
                variations: canonicalProduct.variations,
                price: canonicalProduct.price,
                description: canonicalProduct.description,
                image_count: canonicalProduct.image_count,
                warehouse: canonicalProduct.warehouse 
            });
        }

        const { categoryIds, subcategoryIds } = await this._mapTaxonomies(categoryNames, mapping, taxonomyCache, unmappedLog);
        
        if (categoryIds.length > 0) await product.setCategories(categoryIds);
        if (subcategoryIds.length > 0) await product.setSubcategories(subcategoryIds);

        return { product, state: created ? 'created' : 'updated' };
    }
}

module.exports = PersistenceService;