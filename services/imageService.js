// services/imageService.js

const { S3Client, ListObjectsV2Command } = require('@aws-sdk/client-s3');

const REGION = process.env.AWS_REGION;
const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME;
const ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY;

const s3Client = new S3Client({
  region: REGION,
  credentials: {
    accessKeyId: ACCESS_KEY_ID,
    secretAccessKey: SECRET_ACCESS_KEY
  }
});

async function listObjectsByPrefix(prefix) {
  console.log(`DEBUG: Listing objects with prefix: "${prefix}"`);
  let allObjects = [];
  let continuationToken = undefined;

  try {
    do {
      const command = new ListObjectsV2Command({
        Bucket: BUCKET_NAME,
        Prefix: prefix,
        ContinuationToken: continuationToken
      });

      const response = await s3Client.send(command);

      if (response.Contents) {
        console.log(`DEBUG: Received ${response.Contents.length} objects for prefix "${prefix}" in this batch.`);
        allObjects.push(...response.Contents);
      } else {
        console.log(`DEBUG: No objects found for prefix "${prefix}" in this batch.`);
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    console.log(`DEBUG: Total objects for prefix "${prefix}": ${allObjects.length}`);
  } catch (error) {
    console.error(`ERROR: Failed to list objects for prefix "${prefix}":`, error);
  }

  return allObjects;
}

function getObjectUrl(key) {
  const url = `https://${BUCKET_NAME}.s3.${REGION}.amazonaws.com/${key}`;
  console.log(`DEBUG: Constructed URL: ${url}`);
  return url;
}

/**
 * Obtiene imágenes separadas por tipo:
 * - thumbnailsMini: productos en "products/thumbnails_mini/"
 * - thumbnails: productos en "products/thumbnails/"
 * - fullSize: productos en "products/"
 *
 * No se combinan. El frontend decide cuál usar.
 */
async function getImagesByReference(reference) {
  console.log(`DEBUG: getImagesByReference called with reference: "${reference}"`);

  const thumbnailsMiniPrefix = 'products/thumbnails_mini/';
  const thumbnailsPrefix = 'products/thumbnails/';
  const fullsizePrefix = 'products/';

  const refToMatch = reference.toLowerCase().trim();
  console.log(`DEBUG: Normalized reference for matching: "${refToMatch}"`);

  const [thumbObjectsMini, thumbObjectsRegular, fullObjects] = await Promise.all([
    listObjectsByPrefix(thumbnailsMiniPrefix),
    listObjectsByPrefix(thumbnailsPrefix),
    listObjectsByPrefix(fullsizePrefix)
  ]);

  console.log('DEBUG: Filtering thumbnails_mini...');
  const filteredThumbsMini = thumbObjectsMini
    .filter(obj => obj.Key.toLowerCase().includes(refToMatch))
    .map(obj => getObjectUrl(obj.Key));

  console.log('DEBUG: Filtering thumbnails...');
  const filteredThumbs = thumbObjectsRegular
    .filter(obj => obj.Key.toLowerCase().includes(refToMatch))
    .map(obj => getObjectUrl(obj.Key));

  console.log('DEBUG: Filtering full-size...');
  const filteredFull = fullObjects
    .filter(obj => obj.Key.toLowerCase().includes(refToMatch))
    .map(obj => getObjectUrl(obj.Key));

  console.log(`DEBUG: Filtered thumbnailsMini for "${reference}":`, filteredThumbsMini);
  console.log(`DEBUG: Filtered thumbnails for "${reference}":`, filteredThumbs);
  console.log(`DEBUG: Filtered fullSize for "${reference}":`, filteredFull);

  return {
    thumbnailsMini: filteredThumbsMini,
    thumbnails: filteredThumbs,
    fullSize: filteredFull
  };
}

module.exports = {
  getImagesByReference
};
