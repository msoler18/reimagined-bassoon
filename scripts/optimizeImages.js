const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const inputDir = path.join(__dirname, '../src/assets/products');
const outputDir = path.join(__dirname, '../optimized_images');

const convertImagesToWebP = (directory) => {
  fs.readdir(directory, (err, files) => {
    if (err) {
      console.error('Error leyendo el directorio:', err);
      return;
    }

    files.forEach((file) => {
      const filePath = path.join(directory, file);
      const outputFilePath = path.join(outputDir, file.replace(/\.[^/.]+$/, '.webp'));


      if (/\.(png|jpe?g|jpg)$/i.test(file)) {
        sharp(filePath)
          .webp({ quality: 80 })
          .toFile(outputFilePath)
          .then(() => {
            console.log(`Imagen convertida: ${file} -> ${outputFilePath}`);
          })
          .catch((error) => {
            console.error('Error al convertir la imagen:', error);
          });
      }
    });
  });
};

// Crear la carpeta de salida si no existe
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Llamar a la función para optimizar tanto las imágenes completas como los thumbnails
convertImagesToWebP(inputDir);
convertImagesToWebP(path.join(inputDir, 'thumbnails'));
convertImagesToWebP(path.join(inputDir, 'thumbnails_mini'));
