/**
 * @file PersistenceService.js
 * @description A generic service that handles DB interactions for product synchronization.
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
        if (!canonicalProduct.reference || canonicalProduct.reference.trim() === '') {
            throw new Error(`Product reference is empty for product titled "${canonicalProduct.title || 'N/A'}". Cannot persist.`);
        }
        const reference = canonicalProduct.reference.trim();

        if (!canonicalProduct.slug) {
            canonicalProduct.slug = slugify(canonicalProduct.title || reference, { lower: true, strict: true, remove: /[*+~.()'"!:@]/g });
        }
        
        const [product, created] = await Product.findOrCreate({
            where: { reference: reference },
            defaults: canonicalProduct,
        });

        console.log(`[PersistenceService] Ref: ${reference} - In DB? ${!created}. Action: ${created ? 'CREATE' : 'UPDATE'}`);

        if (!created) {
            await product.update({
                title: canonicalProduct.title,
                variations: canonicalProduct.variations,
                price: canonicalProduct.price,
                description: canonicalProduct.description,
                image_count: canonicalProduct.image_count,
                image_files: canonicalProduct.image_files,
                warehouse: canonicalProduct.warehouse,
            });
        }

        const mapping = this._loadMappingFile(providerName);
        const { categoryIds, subcategoryIds } = await this._mapTaxonomies(categoryNames, mapping, taxonomyCache, unmappedLog);
        
        if (categoryIds.length > 0) await product.setCategories(categoryIds);
        if (subcategoryIds.length > 0) await product.setSubcategories(subcategoryIds);

        return { product, state: created ? 'created' : 'updated' };
    }
}

module.exports = PersistenceService;