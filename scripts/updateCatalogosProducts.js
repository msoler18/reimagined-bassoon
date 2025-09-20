require('dotenv').config();
const { Product, Category, Subcategory, ProductCategory, ProductSubcategory } = require('../models/associations');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');

/**
 * Generates a new title based on product description and reference
 * @param {string} description - Product description
 * @param {string} reference - Product reference
 * @returns {string} - Generated title
 */
const generateTitle = (description, reference) => {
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
};

/**
 * Maps ALL products to NUEVOS PRODUCTOS category
 * @param {string} description - Product description (not used)
 * @param {Object} categoryMap - Category mapping object (not used)
 * @returns {Object} - Always returns NUEVOS PRODUCTOS > Todos
 */
const mapToCategory = (description, categoryMap) => {
  // SIEMPRE usar NUEVOS PRODUCTOS > Todos para todos los productos
  console.log(`    �� All Catalogos Promocionales products go to: NUEVOS PRODUCTOS > Todos`);
  return { targetCategory: 'NUEVOS PRODUCTOS', targetSubcategory: 'Todos' };
};

/**
 * Updates product categories in database
 * @param {Object} product - Product object
 * @param {Object} categoryMapping - Category mapping result
 */
const updateProductCategories = async (product, categoryMapping) => {
  try {
    // Find category by name
    const category = await Category.findOne({
      where: { name: categoryMapping.targetCategory }
    });

    if (!category) {
      console.log(`    ⚠️  Category "${categoryMapping.targetCategory}" not found, skipping...`);
      return false;
    }

    // Find subcategory by name and categoryId
    const subcategory = await Subcategory.findOne({
      where: { 
        name: categoryMapping.targetSubcategory,
        categoryId: category.id 
      }
    });

    if (!subcategory) {
      console.log(`    ⚠️  Subcategory "${categoryMapping.targetSubcategory}" not found, skipping...`);
      return false;
    }

    // Remove existing category associations
    await ProductCategory.destroy({
      where: { ProductId: product.id }
    });

    await ProductSubcategory.destroy({
      where: { ProductId: product.id }
    });

    // Add new category associations
    await ProductCategory.create({
      ProductId: product.id,
      CategoryId: category.id
    });

    await ProductSubcategory.create({
      ProductId: product.id,
      SubcategoryId: subcategory.id
    });

    console.log(`    ✅ Categories updated: ${categoryMapping.targetCategory} > ${categoryMapping.targetSubcategory}`);
    return true;

  } catch (error) {
    console.log(`    ❌ Error updating categories: ${error.message}`);
    return false;
  }
};

/**
 * Updates a single product with error handling
 * @param {Object} product - Product to update
 * @param {Object} categoryMap - Category mapping object
 * @param {boolean} dryRun - If true, only shows what would be changed
 */
const updateSingleProduct = async (product, categoryMap, dryRun) => {
  try {
    console.log(`\n🔄 Processing product ID: ${product.id}`);
    console.log(`   Reference: ${product.reference}`);
    console.log(`   Current title: ${product.title}`);
    console.log(`   Description: ${product.description?.substring(0, 100)}...`);

    // Generate new title
    const newTitle = generateTitle(product.description, product.reference);
    console.log(`   New title: ${newTitle}`);

    // Map to category - SIEMPRE NUEVOS PRODUCTOS > Todos
    const categoryMapping = mapToCategory(product.description, categoryMap);
    console.log(`   Category mapping: ${categoryMapping.targetCategory} > ${categoryMapping.targetSubcategory}`);

    if (!dryRun) {
      // Update product title
      await Product.update(
        { title: newTitle },
        { where: { id: product.id } }
      );

      // Update categories
      const categorySuccess = await updateProductCategories(product, categoryMapping);

      if (categorySuccess) {
        console.log(`   ✅ Product ${product.id} updated successfully`);
        return { success: true, error: null };
      } else {
        console.log(`   ⚠️  Product ${product.id} title updated but categories failed`);
        return { success: true, error: 'Categories failed' };
      }
    } else {
      console.log(`   �� Would update product ${product.id}`);
      return { success: true, error: null };
    }

  } catch (error) {
    console.log(`   ❌ Error processing product ${product.id}: ${error.message}`);
    return { success: false, error: error.message };
  }
};

/**
 * Main update function
 * @param {boolean} dryRun - If true, only shows what would be changed
 */
const updateCatalogosProducts = async (dryRun = false) => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connection successful.');

    if (dryRun) {
      console.log('\n🔍 DRY RUN MODE - No changes will be made\n');
    } else {
      console.log('\n🚀 EXECUTE MODE - Changes will be made\n');
    }

    // Get Catalogos Promocionales products
    const products = await Product.findAll({
      where: { warehouse: 'Catalogos Promocionales' },
      attributes: ['id', 'title', 'reference', 'description', 'warehouse'],
      limit: dryRun ? 2 : undefined, // Limit to 2 products for dry run
      order: [['id', 'ASC']]
    });

    console.log(`\n📦 Found ${products.length} products from Catalogos Promocionales`);
    console.log(`🎯 ALL products will be categorized as: NUEVOS PRODUCTOS > Todos`);
    
    if (products.length === 0) {
      console.log('❌ No products found. Exiting...');
      return;
    }

    let updatedCount = 0;
    let errorCount = 0;
    let categoryErrorCount = 0;

    // Process each product individually
    for (const product of products) {
      const result = await updateSingleProduct(product, null, dryRun);
      
      if (result.success) {
        updatedCount++;
        if (result.error === 'Categories failed') {
          categoryErrorCount++;
        }
      } else {
        errorCount++;
      }
    }

    console.log(`\n📊 Summary:`);
    console.log(`   Products processed: ${products.length}`);
    console.log(`   Successfully updated: ${updatedCount}`);
    console.log(`   Category errors: ${categoryErrorCount}`);
    console.log(`   Total errors: ${errorCount}`);

    if (dryRun) {
      console.log('\n💡 To execute the actual update, run: EXECUTE_UPDATE=true node scripts/updateCatalogosProducts.js');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    await sequelize.close();
    console.log('✅ Database connection closed.');
  }
};

// Check for execution mode using environment variable
const isDryRun = process.env.EXECUTE_UPDATE !== 'true';

if (isDryRun) {
  console.log('🚀 Starting Catalogos Promocionales products update (DRY RUN)');
} else {
  console.log('🚀 Starting Catalogos Promocionales products update (EXECUTE MODE)');
}

updateCatalogosProducts(isDryRun);