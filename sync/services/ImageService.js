/**
 * @file ImageService.js
 * @description A service for downloading, processing, and uploading product images to S3.
 * It uses a hash-based naming convention to ensure immutability.
 */

const sharp = require('sharp');
const axios = require('axios');
const crypto = require('crypto'); // Importar el módulo crypto
const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');

const s3Client = new S3Client({
    region: process.env.AWS_S3_REGION, // Usar AWS_S3_REGION si está definido, si no AWS_REGION
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});

class ImageService {
    // Función helper para crear un hash corto y determinista de la URL
    static _createHash(url) {
        return crypto.createHash('sha1').update(url).digest('hex').substring(0, 10);
    }

    // El método ahora solo necesita la URL y la referencia
    static async processAndUploadFromUrl(imageUrl, productReference) {
        if (!imageUrl || !productReference) return null;

        const fixedReference = productReference.replace(/\s+/g, '_');
        const hash = this._createHash(imageUrl);
        const baseFileName = `_ref_${fixedReference}_-_${hash}.jpg`; // Nuevo esquema de nombrado

        try {
            // 1. Comprueba si el archivo ya existe en S3.
            const headCommand = new HeadObjectCommand({
                Bucket: process.env.AWS_S3_BUCKET_NAME,
                Key: baseFileName,
            });
            await s3Client.send(headCommand);
            
            // Si no hay error, el archivo existe. Devolvemos el nombre del archivo.
            return baseFileName;
        
        } catch (error) {
            // Si el error es 'NotFound', significa que el archivo NO existe y debemos subirlo.
            if (error.name !== 'NotFound') {
                console.error(`[ImageService] Error checking S3 for ${baseFileName}:`, error.message);
                return null; // Otro error (permisos, etc.), no continuar.
            }
            
            // Si es 'NotFound', procedemos con la lógica de subida.
            try {
                const response = await axios.get(imageUrl, { 
                    responseType: 'arraybuffer',
                    timeout: 30000,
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
                return baseFileName; // Devolvemos el nombre del archivo en caso de éxito

            } catch (uploadError) {
                console.error(`[ImageService] Failed to upload image for ref [${productReference}] from URL [${imageUrl}]. Error: ${uploadError.message}`);
                return null;
            }
        }
    }
}

module.exports = ImageService;