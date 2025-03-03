const axios = require('axios');
const puppeteer = require('puppeteer');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const fs = require('fs');
const path = require('path');
const parseDimensionsAndWeight = require('../utils/parseDimensions');
const { formatProductTitleToImage } = require('../utils/stringUtils');
const { transformTitleWithCategory } = require('../utils/transformTitle');

// Variables de configuración (se mantienen)
const imagesFolder = path.join(__dirname, '../../products');
const mainCategoryName = "mugs, botilitos, vasos y termos";
const categoryNumber = 28;
const subcategoryNumber = 130;
const catalogosScrapingUrl = "https://colombia.cdopromocionales.com/catalogo/drinkware"; // Actualiza la URL si es necesario
const wareHouse = 'CDO promocionales';

// Función para sanitizar URLs
function sanitizeUrl(url, baseUrl) {
  try {
    return new URL(url, baseUrl).href;
  } catch (error) {
    console.error('Invalid URL:', url);
    return null;
  }
}

// Función para descargar imágenes
async function downloadImage(url, filename) {
  try {
    const response = await axios({
      url,
      responseType: 'stream',
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'
      }
    });
  
    return new Promise((resolve, reject) => {
      const stream = fs.createWriteStream(filename);
      response.data.pipe(stream);
      stream.on('finish', resolve);
      stream.on('error', reject);
    });
  } catch (error) {
    console.error('Error downloading image:', error);
    throw error;
  }
}

// Función principal para hacer scraping
async function scrapeProducts() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  try {
    console.log(`Navigating to main page: ${catalogosScrapingUrl}`);
    await page.setUserAgent('Mozilla/5.0');
    await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    
    // Espera a que se cargue al menos un producto en la lista
    await page.waitForSelector('#products-list .product_variant', { timeout: 30000 });
    
    // Realizar scroll hasta el final de la página para cargar todos los productos (lazy loading)
    await autoScroll(page);
    
    // Extraer enlaces de productos usando el selector actualizado
    const productLinks = await page.evaluate(() => {
      const sanitizeUrl = (url, baseUrl) => {
        try {
          return new URL(url, baseUrl).href;
        } catch (error) {
          console.error('Invalid URL:', url);
          return null;
        }
      };
      return Array.from(document.querySelectorAll('#products-list .product_variant .variant-container a'))
        .map(element => sanitizeUrl(element.href, window.location.href))
        .filter(url => url);
    });
    
    console.log('Enlaces de productos encontrados:', productLinks);
    
    if (productLinks.length === 0) {
      console.log('No products found on the page. Ending scraper.');
      await browser.close();
      return;
    }
    
    // Procesar cada producto individualmente
    for (const productLink of productLinks) {
      if (!productLink) continue;
      
      try {
        console.log(`Processing product: ${productLink}`);
        // Navegar al producto
        await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });
        
        // Extraer la información del producto usando los nuevos nodos
        const productDataRaw = await page.evaluate(() => {
          const getSafeText = selector => document.querySelector(selector)?.innerText.trim() || '';
          
          // Título mapeado a .details .name
          const title = getSafeText('.details .name');
          // Referencia mapeada a .details .code span
          const reference = getSafeText('.details .code span');
          // Descripción mapeada a .details .description p
          const description = getSafeText('.details .description p');
          
          // Obtención de los datos de embalaje:
          // cleanUnitsPerPackage se toma del nodo .details .packing .quantity .packing-value
          const cleanUnitsPerPackage = getSafeText('.details .packing .quantity .packing-value');
          
          // cleanPackage se arma como objeto con los siguientes pares:
          const measuresLabel = getSafeText('.details .packing .measures .packing-label');
          const measuresValue = getSafeText('.details .packing .measures .packing-value');
          const volumeLabel = getSafeText('.details .packing .volume .packing-label');
          const volumeValue = getSafeText('.details .packing .volume .packing-value');
          const quantityLabel = getSafeText('.details .packing .quantity .packing-label');
          const quantityValue = getSafeText('.details .packing .quantity .packing-value');
          const weightLabel = getSafeText('.details .packing .weight .packing-label');
          const weightValue = getSafeText('.details .packing .weight .packing-value');
          
          const cleanPackage = {
            measures: { label: measuresLabel, value: measuresValue },
            volume: { label: volumeLabel, value: volumeValue },
            quantity: { label: quantityLabel, value: quantityValue },
            weight: { label: weightLabel, value: weightValue },
          };
          
          // Variaciones: se obtienen de .details .colors .colors-list li.color div.color a (atributo title)
          const variationsData = {};
          document.querySelectorAll('.details .colors .colors-list li.color div.color a')
            .forEach(a => {
              const colorName = a.getAttribute('title')?.trim();
              if (colorName) {
                variationsData[colorName] = true;
              }
            });
          
          // Imágenes: se obtienen de .variants-pictures .thumbnails .thumbnail img
          const imageUrls = Array.from(document.querySelectorAll('.variants-pictures .thumbnails .thumbnail img'))
            .map(img => {
              let src = img.getAttribute('src');
              if (src && src.startsWith('//')) {
                src = `https:${src}`;
              }
              return src;
            })
            .filter(src => src);
          
          // Se guarda la URL actual como warehouseUrl
          return { title, reference, description, cleanUnitsPerPackage, cleanPackage, variationsData, imageUrls, url: window.location.href };
        });
        
        // Aplicar la transformación del título (para diferenciar de la competencia)
        const transformedTitle = transformTitleWithCategory(productDataRaw.title, mainCategoryName);
        
        const productData = {
          ...productDataRaw,
          title: transformedTitle,
          url: productLink
        };

        // Validación: si el producto ya existe en la BD (por referencia) se omite
        const existingProduct = await Product.findOne({
          where: { reference: productData.reference }
        });
        if (existingProduct) {
          console.log(`Product ${productData.title} already exists. Skipping creation.`);
          try {
            await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
          } catch (e) {
            await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
          }
          continue;
        }
        
        // Limitar la descarga a máximo 16 imágenes
        const limitedImageUrls = productData.imageUrls.slice(0, 16);
        const totalImages = limitedImageUrls.length;
        
        // Descargar imágenes con la misma convención de nombre
        const downloadPromises = limitedImageUrls.map((url, index) => {
          const filename = path.join(imagesFolder, `_ref_${productData.reference}_img_${index + 1}_of_${totalImages}.jpg`);
          return downloadImage(url, filename);
        });
        
        try {
          await Promise.all(downloadPromises);
          console.log(`Images for product ${productData.title} downloaded successfully.`);
        } catch (error) {
          console.error(`Failed to download images for product ${productData.title}:`, error.message);
        }
        
        // Crear el producto en la base de datos
        const product = await Product.create({
          title: productData.title,
          reference: productData.reference,
          description: productData.description,
          cleanUnitsPerPackage: productData.cleanUnitsPerPackage,
          cleanPackage: productData.cleanPackage,
          variations: productData.variationsData,
          image_count: totalImages,
          warehouse: wareHouse,
          warehouseUrl: productData.url
        });
        console.log(`Product ${productData.title} created.`);
        
        // Asociar categorías y subcategorías
        const category = await Category.findByPk(categoryNumber);
        const subcategory = await Subcategory.findByPk(subcategoryNumber);
        
        if (category) {
          const existingCategories = await product.getCategories({ where: { id: category.id } });
          if (existingCategories.length === 0) {
            await product.addCategory(category);
            console.log(`Category added to product ${productData.title}.`);
          } else {
            console.log(`Category already associated with product ${productData.title}.`);
          }
        }
        
        if (subcategory) {
          const existingSubcategories = await product.getSubcategories({ where: { id: subcategory.id } });
          if (existingSubcategories.length === 0) {
            await product.addSubcategory(subcategory);
            console.log(`Subcategory added to product ${productData.title}.`);
          } else {
            console.log(`Subcategory already associated with product ${productData.title}.`);
          }
        }
        
        console.log(productData);
        
        // Regresar a la página principal para procesar el siguiente producto
        try {
          await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
        } catch (error) {
          console.error('Error during goBack, reloading main page.', error);
          await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
        }
        
      } catch (error) {
        console.error('Error processing product link', productLink, error);
        // Si ocurre algún error, volver a la página principal para continuar con el siguiente producto
        try {
          await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
          await autoScroll(page);
        } catch (e) {
          console.error('Error reloading main page after failure:', e);
        }
      }
    }
    
    // Finalizado el procesamiento de todos los productos, se cierra el navegador
    await browser.close();
  } catch (error) {
    console.error('Error during scraping', error);
    await browser.close();
  }
}

// Función para realizar scroll automático hasta el final de la página (para lazy loading)
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 100;
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= document.body.scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 100);
    });
  });
}

module.exports = {
  scrapeProducts,
};
