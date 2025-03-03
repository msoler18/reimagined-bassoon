const sharp = require('sharp');
const fs = require('fs-extra');
const path = require('path');

const productsDir = path.join(__dirname, '../../products');
const thumbnailsDir = path.join(productsDir, 'thumbnails');
const miniThumbnailsDir = path.join(productsDir, 'thumbnails_mini');

// Crear directorios si no existen
if (!fs.existsSync(thumbnailsDir)) {
  fs.mkdirSync(thumbnailsDir);
}

if (!fs.existsSync(miniThumbnailsDir)) {
  fs.mkdirSync(miniThumbnailsDir);
}

const generateThumbnails = async () => {
  // Filtrar solo archivos .jpg del directorio de productos
  const files = fs.readdirSync(productsDir).filter(file => file.endsWith('.jpg'));

  for (const file of files) {
    const baseName = file; // Mantener el nombre original del archivo

    // Rutas para las miniaturas
    const thumbnailPath = path.join(thumbnailsDir, baseName);
    const miniThumbnailPath = path.join(miniThumbnailsDir, baseName);
    const productImagePath = path.join(productsDir, file);

    try {
      // Generar miniatura (240 x 240) si no existe
      if (!fs.existsSync(thumbnailPath)) {
        await sharp(productImagePath)
          .resize(240, 240, { fit: 'cover' })
          .toFile(thumbnailPath);
        console.log(`Thumbnail created: ${thumbnailPath}`);
      } else {
        console.log(`Thumbnail already exists: ${thumbnailPath}`);
      }

      // Generar mini-miniatura (111 x 111) si no existe
      if (!fs.existsSync(miniThumbnailPath)) {
        await sharp(productImagePath)
          .resize(111, 111, { fit: 'cover' })
          .toFile(miniThumbnailPath);
        console.log(`Mini-thumbnail created: ${miniThumbnailPath}`);
      } else {
        console.log(`Mini-thumbnail already exists: ${miniThumbnailPath}`);
      }
    } catch (error) {
      console.error(`Error processing file ${file}:`, error);
    }
  }
};

generateThumbnails()
  .then(() => console.log('Thumbnail generation process completed'))
  .catch((err) => console.error('Error during thumbnail generation:', err));
