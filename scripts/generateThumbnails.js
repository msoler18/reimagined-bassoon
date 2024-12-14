const sharp = require('sharp');
const fs = require('fs-extra');
const path = require('path');

const productsDir = path.join(__dirname,'../../frontend/src/assets/products');
const thumbnailsDir = path.join(productsDir, 'thumbnails');
const miniThumbnailsDir = path.join(productsDir, 'thumbnails_mini');


if (!fs.existsSync(thumbnailsDir)) {
  fs.mkdirSync(thumbnailsDir);
}

if (!fs.existsSync(miniThumbnailsDir)) {
  fs.mkdirSync(miniThumbnailsDir);
}

// Function to get product reference from image name
const extractReference = (filename) => {
  const match = filename.match(/ref_([A-Za-z0-9-]+)/);
  return match ? match[1] : null;
}


const generateThumbnails = async () => {
  const files = fs.readdirSync(productsDir).filter(file => file.endsWith('.jpg'));

  const referenceMap = {};

  for(const file of files) {
    const reference = extractReference(file);

    if(reference) {
      //Generate only two thumbnails
       if(!referenceMap[reference]) {
        referenceMap[reference] = 0;
       }
       referenceMap[reference]++;

       if(referenceMap[reference] <= 2) {
        const baseName = `${reference}_${referenceMap[reference]}.jpg`;

        //Thumbnail routes
        const thumbnailPath = path.join(thumbnailsDir, baseName);
        const miniThumbnailPath = path.join(miniThumbnailsDir, baseName);
        const productImagePath = path.join(productsDir, file);

        if(!fs.existsSync(thumbnailPath)) {
          // Generate thumbnail 240 x 240
          await sharp(productImagePath)
            .resize(240,240, {fit:'cover'})
            .toFile(thumbnailPath);
        } else {
          console.log(`Thumbnail ${baseName} already exist`);
        }

        if(!fs.existsSync(miniThumbnailPath)) {
          // Generate thumbnail 111 x 111
          await sharp(productImagePath)
            .resize(111, 111, { fit: 'cover' })
            .toFile(miniThumbnailPath);
        } else {
          console.log(`Thumbnail ${baseName} already exist`);
        }
        console.log(`Thumbnails Generated to ${baseName}`);
       }
    }
  }
};

generateThumbnails()
  .then(() => console.log('Process completed'))
  .catch((err) => console.error('Error on thmbnails generation', err));