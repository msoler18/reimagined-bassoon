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

const imagesFolder = path.join(__dirname, '../../products');
const mainCategoryName = "memorias usb";
const categoryNumber = 38;
const subcategoryNumber = 175;

// URL que muestra todos los productos en una sola página mediante query strings
const catalogosScrapingUrl = "https://marpicopromocionales.com/#/productos?categoria=30013";
const wareHouse = 'Marpico';

// URL base a la cual se debe acceder primero
const baseUrl = "https://marpicopromocionales.com/#";

function sanitizeUrl(url, baseUrl) {
  try {
    const sanitizedUrl = new URL(url, baseUrl).href;
    return sanitizedUrl;
  } catch (error) {
    console.error('Invalid URL:', url);
    return null;
  }
}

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

async function scrapeProducts() {
  // Configuramos Puppeteer para lanzar el navegador en modo no-headless,
  // con una ventana maximizada para simular un contexto desktop.
  const browser = await puppeteer.launch({
    headless: false,
    args: ['--start-maximized']  // Abre la ventana maximizada
  });
  const page = await browser.newPage();

  // Forzamos un viewport grande (por ejemplo, 1920x1080)
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
                              'AppleWebKit/537.36 (KHTML, like Gecko) ' +
                              'Chrome/89.0.4389.82 Safari/537.36');

    // PASO 1: Primero navegamos a la página base
    console.log(`Navegando a la página base: ${baseUrl}`);
    await page.goto(baseUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Luego navegamos a la URL de listado de productos
    console.log(`Navegando a la URL de listado: ${catalogosScrapingUrl}`);
    await page.goto(catalogosScrapingUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    await new Promise(resolve => setTimeout(resolve, 2000));

    // PASO 2: Realizar scroll hasta cargar todos los productos (lazy loading)
    await autoScroll(page);

    // Capturamos los enlaces de productos usando el selector indicado
    const productLinks = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('#contenedor-lista .contenedor-producto a.producto'))
        .map(el => el.href)
        .filter(url => url);
    });

    console.log(`Se han capturado ${productLinks.length} URLs de productos:`);
    console.log(productLinks);

    // Iterar sobre cada producto
    for (const productLink of productLinks) {
      if (!productLink) continue;

      try {
        console.log(`Procesando producto: ${productLink}`);
        await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Extraer la información de la página de detalle
        const productDataRaw = await page.evaluate(() => {
          const getSafeText = (selector) => {
            const el = document.querySelector(selector);
            return el ? el.innerText.trim() : '';
          };

          const title = document.querySelector('.card-body b')
            ? document.querySelector('.card-body b').innerText.trim()
            : '';

          const description = getSafeText('.card-body p.ng-star-inserted');

          // Extraer los detalles del bloque .py-3 (Material, Medidas, etc.)
          let details = {};
          const py3Containers = document.querySelectorAll('.card-body .py-3');
          const firstPy3 = [...py3Containers].find(div => div.querySelector('li')); // Encuentra el primer .py-3 con <li>

          if (firstPy3) {
            const liElements = firstPy3.querySelectorAll('li');
            liElements.forEach(li => {
              const bold = li.querySelector('b');
              if (bold) {
                let key = bold.innerText.trim();
                key = key.replace(/:$/, "").trim();
                key = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
                const value = li.innerText.replace(bold.innerText, '').trim();
                details[key] = value;
              }
            });
          }

          // En este caso, se almacena el objeto 'details' en cleanUnitsPerPackage
          const cleanUnitsPerPackage = details;

          // Extraer las variaciones desde 'ul.colors li'
          let inventoryData = [];

          document.querySelectorAll('.col-md-12 .card ul').forEach(ul => {
            let itemData = {};

            ul.querySelectorAll('.list-group-item').forEach(li => {
              const keyText = li.childNodes[0]?.textContent?.trim() || "";
              const boldElement = li.querySelector('b');
              
              if (keyText && boldElement) {
                let key = keyText.replace(/:$/, "").trim();
                key = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
                let value = boldElement.innerText.trim();
                itemData[key] = value;
              }

              // Captura especial para el color si está en un botón con fondo de color
              const colorButton = li.querySelector('button[style*="background"]');
              if (keyText.toLowerCase() === "color" && colorButton) {
                itemData["Color"] = colorButton.style.background;
              }
            });

            if (Object.keys(itemData).length > 0) {
              inventoryData.push(itemData);
            }
          });


          // Extraer las imágenes desde el slider
          let imageUrls = Array.from(document.querySelectorAll('.swiper-wrapper .swiper-slide a img.img-fluid'))
            .map(img => {
              let url = img.getAttribute('src') || '';
              if (url.startsWith('//')) {
                url = 'https:' + url;
              }
              return url;
            })
            .filter(url => url);
          imageUrls = imageUrls.slice(0, 16);

          return {
            title,
            description,
            cleanUnitsPerPackage,
            inventoryData,
            imageUrls
          };
        });

        let reference = '';
        const productUrlParts = productLink.split('#/producto/');
        if (productUrlParts.length > 1) {
          reference = productUrlParts[1];
        }

        const transformedTitle = transformTitleWithCategory(productDataRaw.title, mainCategoryName);

        const productData = {
          title: transformedTitle,
          reference,
          description: productDataRaw.description,
          cleanUnitsPerPackage: '',
          cleanPackage: productDataRaw.cleanUnitsPerPackage, // Se deja vacío según lo solicitado.
          variationsData: productDataRaw.inventoryData,
          imageUrls: productDataRaw.imageUrls,
          url: productLink
        };

        console.log(`Datos extraídos para el producto ${transformedTitle}:`);
        console.log(productData);

        const existingProduct = await Product.findOne({ where: { reference } });
        if (existingProduct) {
          console.log(`El producto con referencia ${reference} ya existe. Saltando...`);
          continue;
        }

        const totalImages = productData.imageUrls.length;
        const downloadPromises = productData.imageUrls.map((url, index) => {
          const formatProductTitle = formatProductTitleToImage(productData.title);
          const filename = path.join(imagesFolder, `_ref_${reference}_img_${index + 1}_of_${totalImages}.jpg`);
          return downloadImage(url, filename);
        });

        try {
          await Promise.all(downloadPromises);
          console.log(`Imágenes del producto ${transformedTitle} descargadas exitosamente.`);
        } catch (error) {
          console.error(`Error al descargar imágenes para el producto ${transformedTitle}:`, error.message);
        }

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
            console.log(`Categoría agregada al producto ${productData.title}.`);
          } else {
            console.log(`La categoría ya estaba asociada al producto ${productData.title}.`);
          }
        }

        if (subcategory) {
          const existingSubcategories = await product.getSubcategories({ where: { id: subcategory.id } });
          if (existingSubcategories.length === 0) {
            await product.addSubcategory(subcategory);
            console.log(`Subcategoría agregada al producto ${productData.title}.`);
          } else {
            console.log(`La subcategoría ya estaba asociada al producto ${productData.title}.`);
          }
        }

        await page.goBack({ waitUntil: 'networkidle2', timeout: 60000 });
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error) {
        console.error('Error procesando el producto:', productLink, error);
      }
    }

    console.log("Scraping completado.");
    await browser.close();
  } catch (error) {
    console.error('Error durante el scraping:', error);
    await browser.close();
  }
}

// Función para realizar el scroll automático hasta que ya no se carguen nuevos productos
async function autoScroll(page) {
  await page.evaluate(async () => {
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    let lastHeight = document.body.scrollHeight;
    while (true) {
      window.scrollTo(0, document.body.scrollHeight);
      await delay(500);
      let newHeight = document.body.scrollHeight;
      if (newHeight === lastHeight) break;
      lastHeight = newHeight;
    }
  });
}

module.exports = {
  scrapeProducts,
};
