/**
 * @file migrateS3Images.js
 * @description Script para actualizar las referencias de imágenes en la base de datos
 * para que coincidan con los nombres reales en S3
 */

const { Product } = require('../models/associations');
const { S3Client, ListObjectsV2Command } = require('@aws-sdk/client-s3');

// Initialize S3 client
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});

async function getS3ImageCount(productReference) {
    try {
        const command = new ListObjectsV2Command({
            Bucket: process.env.AWS_S3_BUCKET_NAME,
            Prefix: `_ref_${productReference}_img_`
        });
        
        const response = await s3Client.send(command);
        const images = response.Contents || [];
        
        // Filtrar solo las imágenes principales (no thumbnails)
        const mainImages = images.filter(img => 
            !img.Key.includes('thumbnails/') && 
            img.Key.endsWith('.jpg')
        );
        
        return mainImages.length;
    } catch (error) {
        console.error(`Error listing S3 objects for ${productReference}:`, error);
        return 0;
    }
}

async function updateProductImageCounts() {
    try {
        const products = await Product.findAll();
        console.log(`Found ${products.length} products to check`);
        
        let updatedCount = 0;
        let checkedCount = 0;
        
        for (const product of products) {
            checkedCount++;
            if (checkedCount % 10 === 0) {
                console.log(`Progress: ${checkedCount}/${products.length} products checked`);
            }
            
            const actualImageCount = await getS3ImageCount(product.reference);
            
            if (actualImageCount > 0 && actualImageCount !== product.image_count) {
                console.log(`Updating ${product.reference}: ${product.image_count} -> ${actualImageCount}`);
                
                await product.update({
                    image_count: actualImageCount
                });
                
                updatedCount++;
            }
        }
        
        console.log(`\nCompleted! Updated ${updatedCount} products out of ${products.length} total`);
    } catch (error) {
        console.error('Error updating products:', error);
    }
}

// Función para verificar un producto específico
async function checkSpecificProduct(reference) {
    try {
        const product = await Product.findOne({ where: { reference } });
        if (!product) {
            console.log(`Product ${reference} not found in database`);
            return;
        }
        
        console.log(`Product ${reference} - DB image_count: ${product.image_count}`);
        
        const actualCount = await getS3ImageCount(reference);
        console.log(`Product ${reference} - S3 actual count: ${actualCount}`);
        
        if (actualCount !== product.image_count) {
            console.log(`Mismatch detected! Updating...`);
            await product.update({ image_count: actualCount });
            console.log(`Updated successfully`);
        } else {
            console.log(`Counts match, no update needed`);
        }
    } catch (error) {
        console.error(`Error checking product ${reference}:`, error);
    }
}

// Ejecutar según el argumento
const args = process.argv.slice(2);
if (args[0] === 'check' && args[1]) {
    // Verificar un producto específico: node migrateS3Images.js check AN0047
    checkSpecificProduct(args[1]);
} else if (args[0] === 'update-all') {
    // Actualizar todos los productos: node migrateS3Images.js update-all
    updateProductImageCounts();
} else {
    console.log('Usage:');
    console.log('  node migrateS3Images.js check <reference>  - Check specific product');
    console.log('  node migrateS3Images.js update-all         - Update all products');
}