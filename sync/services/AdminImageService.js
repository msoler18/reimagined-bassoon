/**
 * @file AdminImageService.js
 * @description Service dedicated to manual CRUD operations for product images (upload/delete).
 * This service is kept separate to avoid modifying the production-stable ImageService.js.
 */

const sharp = require('sharp');
const crypto = require('crypto');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

// Replicamos la configuración del cliente S3 para mantenerlo autocontenido.
const s3Client = new S3Client({
    region: process.env.AWS_S3_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    }
});

class AdminImageService {
    // Función helper para crear un hash determinista
    static _createHash(data) {
        return crypto.createHash('sha1').update(data).digest('hex').substring(0, 10);
    }

    // Función privada para subir las 3 versiones de una imagen
    static async _uploadVersions(buffer, baseFileName) {
        const imageVersions = {
            original: { buffer, path: baseFileName },
            thumbnail: { buffer: await sharp(buffer).resize(240, 240, { fit: 'cover' }).jpeg().toBuffer(), path: `thumbnails/${baseFileName}` },
            mini_thumbnail: { buffer: await sharp(buffer).resize(111, 111, { fit: 'cover' }).jpeg().toBuffer(), path: `thumbnails_mini/${baseFileName}` }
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
    }

    /**
     * Procesa un buffer de archivo (de multer), le asigna un nombre único con hash,
     * y sube las 3 versiones (original, thumbnail, mini_thumbnail) a S3.
     * @param {Buffer} fileBuffer - El buffer del archivo de imagen.
     * @param {string} productReference - La referencia del producto para el nombrado.
     * @returns {Promise<string|null>} El nombre del archivo base o null si falla.
     */
    static async processAndUploadFromFileBuffer(fileBuffer, productReference) {
        if (!fileBuffer || !productReference) return null;
        
        const fixedReference = productReference.replace(/\s+/g, '_');
        const hash = this._createHash(fileBuffer); 
        const baseFileName = `_ref_${fixedReference}_-_${hash}.jpg`;

        try {
            await this._uploadVersions(fileBuffer, baseFileName);
            console.log(`[AdminImageService] Successfully uploaded new image from file buffer: ${baseFileName}`);
            return baseFileName;
        } catch (uploadError) {
            console.error(`[AdminImageService] Failed to upload from file buffer for ref [${productReference}]. Error: ${uploadError.message}`);
            return null;
        }
    }

    /**
     * Elimina una imagen y sus dos thumbnails asociados de S3.
     * @param {string} fileName - El nombre del archivo base a eliminar.
     * @returns {Promise<boolean>} True si tuvo éxito, false si falló.
     */
    static async deleteImageFromS3(fileName) {
        if (!fileName) return false;
        try {
            const pathsToDelete = [
                fileName,
                `thumbnails/${fileName}`,
                `thumbnails_mini/${fileName}`
            ];

            for (const path of pathsToDelete) {
                const deleteCommand = new DeleteObjectCommand({
                    Bucket: process.env.AWS_S3_BUCKET_NAME,
                    Key: path,
                });
                // No esperamos un error si el archivo no existe, simplemente intentamos borrar.
                await s3Client.send(deleteCommand);
            }
            console.log(`[AdminImageService] Successfully deleted image ${fileName} and its thumbnails from S3.`);
            return true;
        } catch (error) {
            // Solo logueamos el error, pero no necesariamente fallamos la operación si un thumbnail no existía.
            console.error(`[AdminImageService] Error deleting image ${fileName} from S3. It might have been partially deleted. Error: ${error.message}`);
            return false;
        }
    }
}

module.exports = AdminImageService;