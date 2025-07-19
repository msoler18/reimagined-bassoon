/**
 * @file ImageService.js
 * @description A service for downloading, processing, and uploading product images to S3.
 * It handles resizing to various thumbnail dimensions and follows the project's specific naming convention.
 */

const sharp = require('sharp');
const axios = require('axios');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

// Initialize the S3 client using credentials from environment variables.
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});

class ImageService {

    /**
     * Downloads an image from a URL, creates thumbnails, and uploads all versions to S3.
     * 
     * @param {string} imageUrl - The public URL of the source image from the provider.
     * @param {string} productReference - The unique reference/SKU of the product.
     * @param {number} imageIndex - The 1-based index of this image for the product (e.g., 1 for the first image).
     * @param {number} totalImages - The total number of images associated with this product.
     * @returns {Promise<boolean>} - A promise that resolves to `true` on success, `false` on failure.
     */
    static async processAndUploadFromUrl(imageUrl, productReference, imageIndex, totalImages) {
        if (!imageUrl || !productReference) {
            console.error('[ImageService] Error: Image URL or Product Reference not provided.');
            return false;
        }

        try {
            // 1. Download the image into a buffer
            const response = await axios.get(imageUrl, { responseType: 'arraybuffer' });
            const originalBuffer = Buffer.from(response.data, 'binary');

            // Sanitize reference for the filename, replacing spaces with underscores.
            const fixedReference = productReference.replace(/\s+/g, '_');
            const baseFileName = `_ref_${fixedReference}_img_${imageIndex}_of_${totalImages}.jpg`;

            // 2. Define all image versions to be created and uploaded
            const imageVersions = {
                original: {
                    buffer: originalBuffer,
                    path: baseFileName // Upload to the root of the bucket
                },
                thumbnail: {
                    buffer: await sharp(originalBuffer).resize(240, 240, { fit: 'cover' }).jpeg().toBuffer(),
                    path: `thumbnails/${baseFileName}` // Upload to 'thumbnails/' folder
                },
                mini_thumbnail: {
                    buffer: await sharp(originalBuffer).resize(111, 111, { fit: 'cover' }).jpeg().toBuffer(),
                    path: `thumbnails_mini/${baseFileName}` // Upload to 'thumbnails_mini/' folder
                }
            };

            // 3. Loop through versions and upload each to S3
            for (const version of Object.values(imageVersions)) {
                const command = new PutObjectCommand({
                    // THIS IS THE CORRECTED VARIABLE NAME
                    Bucket: process.env.AWS_S3_BUCKET_NAME, 
                    Key: version.path,
                    Body: version.buffer,
                    ContentType: 'image/jpeg',
                });
                await s3Client.send(command);
            }
            
            return true;

        } catch (error) {
            // Provide detailed error logging for easier debugging
            console.error(`[ImageService] Failed to process image for ref [${productReference}] from URL [${imageUrl}]. Error: ${error.message}`);
            return false;
        }
    }
}

module.exports = ImageService;