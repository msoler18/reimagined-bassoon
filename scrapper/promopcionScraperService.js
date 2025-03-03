const axios = require('axios');
const puppeteer = require('puppeteer');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const fs = require('fs');
const path = require('path');
const { formatProductTitleToImage } = require('../utils/stringUtils');
const { transformTitleWithCategory } = require('../utils/transformTitle');

// Variables de configuración (se mantienen)
const imagesFolder = path.join(__dirname, '../../products');
const mainCategoryName = "nuevos productos 2023";
const categoryNumber = 29;
const subcategoryNumber = 131;
const catalogosScrapingUrl = "https://www.promoopcioncolombia.co/search.php?op=AK&fam=macro_articulos_para_viaje"; // Actualiza la URL si es necesario
const wareHouse = 'PromoOpcion';

// Función para sanitizar URLs (si es necesario)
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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36'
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

// Función para hacer scroll (para lazy loading)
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

// Función para recolectar todos los enlaces de producto recorriendo la paginación
async function collectProductLinks(page) {
  let allLinks = [];
  let hasNext = true;
  while (hasNext) {
    // Extraer enlaces de productos de la página actual
    const links = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.page-header2 .col-md-12 .row .col-sm-9 .thumbnail .col-md-7 .col-md-12 a'))
        .map(el => el.href)
        .filter(url => url);
    });
    console.log(`Encontrados ${links.length} enlaces en esta página.`);
    allLinks.push(...links);

    // Intentar obtener el enlace "Siguiente" de la paginación
    const nextPageLink = await page.evaluate(() => {
      const paginationLinks = Array.from(document.querySelectorAll('ul.pagination li a'));
      const nextLink = paginationLinks.find(link => link.textContent.trim() === '»');
      return nextLink ? nextLink.getAttribute('href') : null;
    });
    if (nextPageLink) {
      // Convertir la ruta relativa a absoluta usando page.url() como base
      const absoluteNextLink = new URL(nextPageLink, page.url()).href;
      console.log(`Pasando a la siguiente página: ${absoluteNextLink}`);
      try {
        await page.goto(absoluteNextLink, { waitUntil: 'networkidle2', timeout: 60000 });
        await autoScroll(page);
      } catch (e) {
        console.error("Error during pagination goto:", e);
        // Intentar reintentar una vez
        try {
          await page.waitForTimeout(2000);
          await page.goto(absoluteNextLink, { waitUntil: 'networkidle2', timeout: 60000 });
          await autoScroll(page);
        } catch (e2) {
          console.error("No se pudo avanzar en la paginación:", e2);
          hasNext = false;
        }
      }
    } else {
      hasNext = false;
      console.log('No se encontró enlace de siguiente página.');
    }
  }
  return Array.from(new Set(allLinks));
}

// Función principal para hacer scraping
async function scrapeProducts() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  // Forzar modo desktop: viewport y user agent de escritorio
  await page.setViewport({ width: 1920, height: 1080 });
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36');

  try {
    console.log(`Navigating to main page: ${catalogosScrapingUrl}`);
    await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForSelector('.page-header2 .col-md-12 .row .col-sm-9 .thumbnail .col-md-7 .col-md-12 a', { timeout: 30000 });
    await autoScroll(page);

    // Recoger enlaces de productos de todas las páginas
    const productLinks = await collectProductLinks(page);
    console.log('Total de enlaces de productos encontrados:', productLinks.length);
    if (productLinks.length === 0) {
      console.log('No products found on the site. Ending scraper.');
      await browser.close();
      return;
    }
    
    // Procesar cada producto individualmente
    for (const productLink of productLinks) {
      if (!productLink) continue;
      try {
        console.log(`Processing product: ${productLink}`);
        await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });
        
        // Extraer la información del producto
        const productDataRaw = await page.evaluate(() => {
          const getSafeText = selector => document.querySelector(selector)?.innerText.trim() || '';
          
          // Extraer título desde la tabla
          const title = getSafeText('table.table.table-hover.table-responsive tbody tr td[colspan="2"] h6');
          // Extraer referencia desde el nodo .item-code
          const reference = getSafeText('.item-code');
          
          // Extraer la descripción: buscar el td que contenga "Descripción:" y quitar ese prefijo
          let description = '';
          const tdCells = Array.from(document.querySelectorAll('table.table.table-hover.table-responsive tbody tr td[colspan="2"]'));
          const descCell = tdCells.find(cell => cell.innerText.includes("Descripción:"));
          if (descCell) {
            description = descCell.innerText.trim().replace(/^Descripción:\s*/i, '');
          }
          
          // Función auxiliar para buscar texto en la fila siguiente a una etiqueta
          function getTextAfterLabel(labelText) {
            const rows = Array.from(document.querySelectorAll('table.table.table-hover.table-responsive tbody tr'));
            for (let row of rows) {
              if (row.innerText.includes(labelText)) {
                const tds = row.querySelectorAll('td');
                if (tds.length >= 2) {
                  return tds[1].innerText.trim();
                }
              }
            }
            return '';
          }
          
          // Extraer valores para cleanPackage usando las etiquetas
          const medidaValue = getTextAfterLabel("MEDIDA:");
          const pesoValue = getTextAfterLabel("PESO:");
          const cantidadValue = getTextAfterLabel("CANTIDAD:");
          
          const cleanPackage = {
            measures: { label: "Medidas:", value: medidaValue },
            weight: { label: "Peso total:", value: pesoValue },
            quantity: { label: "Cantidad por caja:", value: cantidadValue },
            volume: { label: "Volumen:", value: "" }
          };
          
          const cleanUnitsPerPackage = cantidadValue;
          
          // Extraer variaciones: iterar sobre li de ul.colors y obtener el atributo title
          const variationsData = {};
          document.querySelectorAll('ul.colors li').forEach(li => {
            const colorName = li.getAttribute('title')?.trim();
            if (colorName) {
              variationsData[colorName] = true;
            }
          });
          
          // Extraer imágenes: de .swiper-wrapper img.thumbnail y convertir rutas relativas a absolutas
          const imageUrls = Array.from(document.querySelectorAll('.swiper-wrapper img.thumbnail'))
            .map(img => {
              let src = img.getAttribute('src');
              if (src) {
                src = new URL(src, window.location.href).href;
              }
              return src;
            })
            .filter(src => src);
          
          return { title, reference, description, cleanUnitsPerPackage, cleanPackage, variationsData, imageUrls, url: window.location.href };
        });
        
        // Aplicar la transformación del título
        const transformedTitle = transformTitleWithCategory(productDataRaw.title, mainCategoryName);
        const productData = { ...productDataRaw, title: transformedTitle, url: productLink };

        // Validar si el producto ya existe (por referencia)
        const existingProduct = await Product.findOne({ where: { reference: productData.reference } });
        if (existingProduct) {
          console.log(`Product ${productData.title} already exists. Skipping creation.`);
          continue;
        }
        
        // Limitar la descarga a máximo 16 imágenes
        const limitedImageUrls = productData.imageUrls.slice(0, 16);
        const totalImages = limitedImageUrls.length;
        
        // Descargar imágenes con la convención de nombres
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
      } catch (error) {
        console.error('Error processing product link', productLink, error);
      }
    }
    
    // Finalizar: cerrar el navegador
    await browser.close();
  } catch (error) {
    console.error('Error during scraping', error);
    await browser.close();
  }
}

module.exports = { scrapeProducts };
