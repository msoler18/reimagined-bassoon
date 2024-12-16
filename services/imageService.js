const REGION = process.env.AWS_REGION;
const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME;

// Función para generar URLs predecibles
function generateImageUrls(reference, maxImages = 10) {
  const BASE_URL = `https://${BUCKET_NAME}.s3.${REGION}.amazonaws.com`;

  return {
    thumbnailsMini: Array.from({ length: maxImages }, (_, i) =>
      `${BASE_URL}/thumbnails_mini/_ref_${reference}_img_${i + 1}_of_${maxImages}.jpg`
    ),
    thumbnails: Array.from({ length: maxImages }, (_, i) =>
      `${BASE_URL}/thumbnails/_ref_${reference}_img_${i + 1}_of_${maxImages}.jpg`
    ),
    fullSize: Array.from({ length: maxImages }, (_, i) =>
      `${BASE_URL}/_ref_${reference}_img_${i + 1}_of_${maxImages}.jpg`
    )
  };
}

// Función principal
async function getImagesByReference(reference) {
  // console.log(`DEBUG: Generating URLs for reference "${reference}"`);

  const MAX_IMAGES = 10; // Límite máximo de imágenes por referencia
  return generateImageUrls(reference, MAX_IMAGES);
}

module.exports = {
  getImagesByReference
};
