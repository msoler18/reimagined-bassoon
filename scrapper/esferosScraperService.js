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

// Variables de configuración
const imagesFolder = path.join(__dirname, '../../products');
const mainCategoryName = "variedades";
const categoryNumber = 39;
const subcategoryNumber = 192;
const catalogosScrapingUrl = "https://esferos.com/collections/nacional";
const wareHouse = 'Boton Promo';

// Helper para simular "sleep" (reemplaza waitForTimeout)
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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

// Función para hacer scroll infinito real en la página de colección
// hasta que no aparezcan más productos.
async function scrollUntilNoMoreProducts(page) {
  console.log('Scrolling until no more products are loaded...');
  let previousHeight = await page.evaluate('document.body.scrollHeight');
  let sameHeightCount = 0;  // Para cortar el bucle si no cargan más productos repetidamente

  while (true) {
    // Scrollea hasta el final
    await page.evaluate('window.scrollBy(0, document.body.scrollHeight)');

    // Espera un poco para que cargue contenido
    await delay(2000);  // <-- Reemplaza page.waitForTimeout(2000)

    // Revisamos la altura del documento
    let newHeight = await page.evaluate('document.body.scrollHeight');
    if (newHeight === previousHeight) {
      sameHeightCount++;
    } else {
      sameHeightCount = 0;
    }
    // Si la altura no cambia tras varios intentos, salimos
    if (sameHeightCount >= 3) {
      break;
    }
    previousHeight = newHeight;
  }
  console.log('Finished scrolling. No more products loaded.');
}

// Función principal para hacer scraping
async function scrapeProducts() {
  // 1. Lanzar el navegador y fijar una vista "desktop".
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  
  // Ajustar viewport para forzar vista escritorio
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    console.log(`Navigating to main page: ${catalogosScrapingUrl}`);

    // Fijar un userAgent de escritorio
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3');

    // Ir a la colección
    await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    
    // Esperar a que se cargue al menos un producto en la lista.
    await page.waitForSelector('#ap_productlist .slider__item .product-item__image-wrapper a.product-item__aspect-ratio', { timeout: 30000 });
    
    // 2. Realizar scroll infinito real hasta que no se carguen más productos
    await scrollUntilNoMoreProducts(page);
    
    // 3. Extraer enlaces de productos
    const productLinks = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('#ap_productlist .slider__item .product-item__image-wrapper a.product-item__aspect-ratio'))
        .map(el => el.href)
        .filter(url => url);
    });
    
    console.log('Found product links:', productLinks);
    
    if (productLinks.length === 0) {
      console.log('No products found on the page. Ending scraper.');
      await browser.close();
      return;
    }
    
    // 4. Procesar cada producto individualmente
    for (const productLink of productLinks) {
      if (!productLink) continue;
      
      try {
        console.log(`Processing product: ${productLink}`);
        // Navegar al detalle del producto
        await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });
        
        // 4.1. Esperar a que aparezca la .ficha table (si no aparece en 8s, asumimos que no existe)
        try {
          await page.waitForSelector('.product-tabs__content .ficha table', { timeout: 8000 });
        } catch (err) {
          console.log('No se encontró la tabla .ficha table. Continuando...');
        }
        
        // 4.2. Extraer la información del producto
        const productDataRaw = await page.evaluate(() => {
          const getSafeText = (selector) =>
            document.querySelector(selector)?.innerText.trim() || '';
          
          // Título
          const title = getSafeText('.ap-productmeta__title') || 'Untitled';
          
          // Referencia
          const referenceTemp = getSafeText('.ap-productmeta__sku-number');
          const reference = referenceTemp || (title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now());
          
          // Descripción
          const descriptionNodes = document.querySelectorAll('.product-description p');
          const description = Array.from(descriptionNodes).map(p => p.innerText.trim()).join('\n');
          
          // Empaque / Packaging: extraer de las tablas dentro de .ficha (si existen)
          const tables = document.querySelectorAll('.product-tabs__content .ficha table');
          let packaging = {};

          if (tables.length >= 1) {
            // Primera tabla: buscar filas con "Largo", "Material", "Tipo de impresion"
            const firstRows = tables[0].querySelectorAll('tr');
            firstRows.forEach(tr => {
              const th = tr.querySelector('th');
              const td = tr.querySelector('td');
              if (th && td) {
                const thText = th.innerText.trim().toLowerCase();
                const tdText = td.innerText.trim();
                if (thText.includes('largo')) {
                  packaging.largo = tdText;
                }
                if (thText.includes('material')) {
                  packaging.material = tdText;
                }
                if (thText.includes('tipo de impresion')) {
                  packaging.tipo_impresion = tdText;
                }
              }
            });
          }
          
          if (tables.length >= 2) {
            // Segunda tabla: buscar filas con "Área de impresión", "Flete", "Empaque"
            const secondRows = tables[1].querySelectorAll('tr');
            secondRows.forEach(tr => {
              const th = tr.querySelector('th');
              const td = tr.querySelector('td');
              if (th && td) {
                const thText = th.innerText.trim().toLowerCase();
                const tdText = td.innerText.trim();
                if (thText.includes('área de impresión')) {
                  packaging.area_impresion = tdText;
                }
                if (thText.includes('flete')) {
                  packaging.flete = tdText;
                }
                if (thText.includes('empaque')) {
                  packaging.empaque = tdText;
                }
              }
            });
          }
          
          // Unidades por paquete (si existiera .details .packing .quantity .packing-value, etc.)
          const cleanUnitsPerPackage = getSafeText('.details .packing .quantity .packing-value') || '';
          
          // Variaciones (colores) dentro de .block-swatch-list .block-swatch
          const variationsData = [];
          document.querySelectorAll('.block-swatch-list .block-swatch').forEach(swatch => {
            const input = swatch.querySelector('input');
            if (input) {
              const value = input.getAttribute('value')?.trim();
              if (value) {
                variationsData.push({ Variedad: value });
              }
            }
          });
          
          // Imágenes
          let imageUrls = Array.from(
            document.querySelectorAll('.product__thumbnail-list-inner .product__thumbnail-item .product__thumbnail img')
          ).map(img => {
            let src = img.getAttribute('src') || '';
            if (src.startsWith('//')) {
              src = 'https:' + src;
            }
            // Reemplazar el query string width por 800
            src = src.replace(/width=\d+/, 'width=800');
            return src;
          });
          imageUrls = imageUrls.slice(0, 16);
          
          // Retornar todo
          return {
            title,
            reference,
            description,
            cleanUnitsPerPackage,
            cleanPackage: packaging,
            variationsData,
            imageUrls,
            url: window.location.href
          };
        });
        
        // 4.3. Aplicar transformación del título para diferenciar de la competencia
        const transformedTitle = transformTitleWithCategory(productDataRaw.title, mainCategoryName);
        const productData = {
          ...productDataRaw,
          title: transformedTitle,
          url: productLink
        };
        
        // 4.4. Verificar si ya existe un producto con la misma referencia
        const existingProduct = await Product.findOne({ where: { reference: productData.reference } });
        if (existingProduct) {
          console.log(`Product ${productData.title} already exists. Skipping creation.`);
          try {
            await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
          } catch (e) {
            await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
          }
          continue;
        }
        
        // 4.5. Descargar imágenes (máximo 16)
        const limitedImageUrls = productData.imageUrls.slice(0, 16);
        const totalImages = limitedImageUrls.length;
        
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
        
        // 4.6. (Opcional) Insertar en DB si lo deseas
        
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
      
        
        // 4.7. Mostrar en consola el objeto final que se guardaría
        console.log('Product data to be saved:', productData);
        
        // 4.8. Volver a la página principal para procesar el siguiente producto
        try {
          await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
        } catch (error) {
          console.error('Error during goBack, reloading main page.', error);
          await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
        }
        
      } catch (error) {
        console.error('Error processing product link', productLink, error);
        // En caso de error, intentar recargar la página principal y continuar
        try {
          await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
          await scrollUntilNoMoreProducts(page);
        } catch (e) {
          console.error('Error reloading main page after failure:', e);
        }
      }
    }
    
    console.log("Scraping completed.");
    await browser.close();
  } catch (error) {
    console.error('Error during scraping', error);
    await browser.close();
  }
}

module.exports = {
  scrapeProducts,
};
