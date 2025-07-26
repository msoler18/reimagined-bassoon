/**
 * @file ImageService.js
 * @description A service for downloading, processing, and uploading product images to S3.
 * It handles resizing to various thumbnail dimensions and follows the project's specific naming convention.
 */

const sharp = require('sharp');
const axios = require('axios');
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');

// Initialize the S3 client using credentials from environment variables.
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});


class ImageService {
    static async processAndUploadFromUrl(imageUrl, productReference, imageIndex, totalImages) {
        if (!imageUrl || !productReference) return false;

        const fixedReference = productReference.replace(/\s+/g, '_');
        const baseFileName = `_ref_${fixedReference}_img_${imageIndex}_of_${totalImages}.jpg`;

        try {
            // --- NUEVA LÓGICA DE VERIFICACIÓN ---
            // 1. Comprueba si el archivo original ya existe en S3.
            const headCommand = new HeadObjectCommand({
                Bucket: process.env.AWS_S3_BUCKET_NAME,
                Key: baseFileName,
            });
            await s3Client.send(headCommand);
            
            // Si el comando anterior no lanzó un error, el archivo existe.
            console.log(`[ImageService] Image ${baseFileName} already exists on S3. Skipping.`);
            return true;
        
        } catch (error) {
            // Si el error es 'NotFound', significa que el archivo NO existe y debemos subirlo.
            if (error.name !== 'NotFound') {
                console.error(`[ImageService] Error checking S3 for ${baseFileName}:`, error.message);
                return false; // Otro error (permisos, etc.), no continuar.
            }
            
            // Si es 'NotFound', procedemos con la lógica de subida como antes.
            try {
                const response = await axios.get(imageUrl, { 
                    responseType: 'arraybuffer',
                    timeout: 30000, // 30 segundos de timeout
                    maxContentLength: 50 * 1024 * 1024, // 50MB max
                    maxBodyLength: 50 * 1024 * 1024
                });
                const originalBuffer = Buffer.from(response.data, 'binary');

                const imageVersions = {
                    original: { buffer: originalBuffer, path: baseFileName },
                    thumbnail: { buffer: await sharp(originalBuffer).resize(240, 240, { fit: 'cover' }).jpeg().toBuffer(), path: `thumbnails/${baseFileName}` },
                    mini_thumbnail: { buffer: await sharp(originalBuffer).resize(111, 111, { fit: 'cover' }).jpeg().toBuffer(), path: `thumbnails_mini/${baseFileName}` }
                };

                for (const version of Object.values(imageVersions)) {
                    const putCommand = new PutObjectCommand({
                        Bucket: process.env.AWS_S3_BUCKET_NAME,
                        Key: version.path,
                        Body: version.buffer,
                        ContentType: 'image/jpeg'
                    });
                    await s3Client.send(putCommand);
                }
                console.log(`[ImageService] Successfully uploaded new image ${baseFileName}`);
                return true;

            } catch (uploadError) {
                console.error(`[ImageService] Failed to upload image for ref [${productReference}] from URL [${imageUrl}]. Error: ${uploadError.message}`);
                return false;
            }
        }
    }
}

module.exports = ImageService;