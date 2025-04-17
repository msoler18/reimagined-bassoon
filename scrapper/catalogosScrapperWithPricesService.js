'use strict';

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const readline = require('readline');

// Descomenta e importa tus modelos
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');

const parseDimensionsAndWeight = require('../utils/parseDimensions');
const { formatProductTitleToImage } = require('../utils/stringUtils');
const { transformTitleWithCategory } = require('../utils/transformTitle');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://www.catalogospromocionales.com/contenido/login.aspx';
const subcategoriasUrl = 'https://www.catalogospromocionales.com/seccion/subcategorias.html';

// Carpeta para guardar imágenes (si se habilita la descarga)
const imagesFolder = path.join(__dirname, '../../products');

// IDs fijos para asignar a productos nuevos en la DB
const fixedCategoryId = 29;
const fixedSubcategoryId = 131;

// Nombre de la categoría principal para la función transformTitleWithCategory
const mainCategoryName = 'variedades';

// Nombre del warehouse (almacén)
const wareHouse = 'Catalogos promocionales';

/* -------------------------------------------------
   UTILIDADES
------------------------------------------------- */
function waitForUserInput(promptText) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  return new Promise(resolve => {
    rl.question(promptText, () => {
      rl.close();
      resolve();
    });
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => {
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

async function downloadImage(url, filename) {
  try {
    const response = await axios({
      url,
      responseType: 'stream',
      timeout: 60000,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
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

/* -------------------------------------------------
   EXTRACCIÓN DE ENLACES DE CATEGORÍAS
------------------------------------------------- */
async function extractCategoriasTodos(page) {
  await page.goto(subcategoriasUrl, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForSelector('div.fil-categorias div.categoria');
  const todosLinks = await page.evaluate(() => {
    const links1 = Array.from(document.querySelectorAll('div.categoria div.conte ul.todos li a'));
    const links2 = Array.from(document.querySelectorAll('div.categoria div.conte ul.todos2 li a'));
    const allLinks = links1.concat(links2);
    return allLinks.map(a => a.href);
  });
  console.log(`Se encontraron ${todosLinks.length} enlaces "Todos" de categorías.`);
  return todosLinks;
}

/* -------------------------------------------------
   MOSTRAR TODOS LOS PRODUCTOS
------------------------------------------------- */
async function clickMostrarTodos(page) {
  try {
    await page.waitForSelector('#ctl00_ContentPlaceHolder1_Todos2', { timeout: 15000 });
    console.log('Haciendo click en el botón "Todos" para mostrar todos los productos...');
    await page.click('#ctl00_ContentPlaceHolder1_Todos2');
    await delay(4000);
    await autoScroll(page);
  } catch (err) {
    console.error('Error al hacer click en el botón "Todos":', err);
  }
}

/* -------------------------------------------------
   EXTRAER ENLACES DE PRODUCTOS
------------------------------------------------- */
async function extractProductLinks(page) {
  const productLinks = await page.evaluate(() => {
    const links = Array.from(document.querySelectorAll('.dataProd h3 a'));
    return links.map(a => a.href).filter(Boolean);
  });
  console.log(`Encontrados ${productLinks.length} enlaces de productos en la página.`);
  return productLinks;
}

/* -------------------------------------------------
   EXTRAER DETALLES DEL PRODUCTO
------------------------------------------------- */
async function extractProductDetails(page) {
  return await page.evaluate(() => {
    const getSafeText = selector => document.querySelector(selector)?.innerText.trim() || '';
    const title = getSafeText('div.prodsCol2 h2');
    const reference = getSafeText('p.prodRef');
    const description = getSafeText('p.prodDescr');
    const unitsPerPackage = getSafeText('.tableEmbalaje .table-list tr:first-child td:nth-child(2)');
    const packageText = getSafeText('.tableEmbalaje .table-list tr:nth-child(2) td:nth-child(2)');

    function getPriceObject() {
      const rows = document.querySelectorAll('.tableEmbalaje .table-list tr');
      let priceRow = null;
      for (let row of rows) {
        const firstTd = row.querySelector('td');
        if (firstTd && firstTd.innerText.trim().toLowerCase() === 'precio') {
          priceRow = row;
          break;
        }
      }
      if (!priceRow) return {};
      const tds = priceRow.querySelectorAll('td');
      if (tds.length < 2) return {};
      const priceTd = tds[1];
      if (!priceTd) return {};

      const lines = priceTd.innerText.split('\n').map(l => l.trim()).filter(l => l);
      let validLine = lines.find(line => line.includes('$')) || lines[0];
      const tokens = validLine.split(' ');
      validLine = tokens.find(token => token.includes('$')) || validLine;
      return { Precio: validLine };
    }

    const priceObject = getPriceObject();

    const variationsData = {};
    const varRows = document.querySelectorAll('table.tableInfoProd tr:nth-child(n+3)');
    varRows.forEach(row => {
      const varName = row.querySelector('td:first-child')?.innerText.trim();
      const varQuantity = row.querySelector('td:nth-child(2)')?.innerText.trim();
      if (varName && varQuantity) {
        variationsData[varName] = varQuantity;
      }
    });

    const imageUrls = Array.from(document.querySelectorAll('div#gal1 a img'))
      .map(img => img.getAttribute('src') || '')
      .filter(src => src)
      .map(src => src.startsWith('//') ? 'https:' + src : src);

    return {
      title,
      reference,
      description,
      unitsPerPackage,
      packageText,
      priceObject,
      variationsData,
      imageUrls
    };
  });
}

/* -------------------------------------------------
   FLUJO PRINCIPAL DEL SCRAPER
------------------------------------------------- */
async function scrapeBodegaManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Login manual
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador abierto.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés en la página de subcategorías, presiona Enter para continuar...");

    // 2. Ir a subcategorías
    console.log(`Navegando a la página de subcategorías: ${subcategoriasUrl}`);
    await page.goto(subcategoriasUrl, { waitUntil: 'networkidle2', timeout: 60000 });

    // 3. Extraer enlaces "Todos"
    const todosLinks = await extractCategoriasTodos(page);

    // Preparar category y subcategory (siempre las mismas para productos nuevos)
    const category = await Category.findByPk(fixedCategoryId);
    const subcategory = await Subcategory.findByPk(fixedSubcategoryId);

    // 4. Recorrer cada categoría
    for (const todosLink of todosLinks) {
      console.log(`\n=== Procesando Categoría (Todos): ${todosLink} ===`);
      await page.goto(todosLink, { waitUntil: 'networkidle2', timeout: 60000 });
      await autoScroll(page);

      // Mostrar todos los productos
      await clickMostrarTodos(page);

      // Extraer URLs de productos
      const productLinks = await extractProductLinks(page);
      console.log(`Total de productos encontrados: ${productLinks.length}`);

      // Recorrer cada producto
      for (const productLink of productLinks) {
        console.log(`\n[Producto] Navegando a: ${productLink}`);
        try {
          await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });
          await delay(2000);

          // Extraer detalles del producto
          const details = await extractProductDetails(page);
          const cleanUnits = details.unitsPerPackage.replace(/\D/g, '');
          const cleanPack = parseDimensionsAndWeight(details.packageText);
          const transformedTitle = transformTitleWithCategory(details.title, mainCategoryName);

          // Armar objeto final
          const productData = {
            title: transformedTitle,
            reference: details.reference,
            description: details.description,
            cleanUnitsPerPackage: cleanUnits,
            cleanPackage: cleanPack,
            variations: details.variationsData,     // JSON
            price: details.priceObject,             // JSON
            imageUrls: details.imageUrls,
            warehouse: wareHouse,
            warehouseUrl: productLink
          };

          // Buscar si el producto ya existe por referencia
          const existingProduct = await Product.findOne({
            where: { reference: details.reference }
          });

          if (existingProduct) {
            console.log(`[Producto EXISTENTE] (Ref: ${details.reference}) => Actualizar precio y variaciones...`);
            // Actualizar solo price y variations
            existingProduct.price = productData.price;
            existingProduct.variations = productData.variations;
            await existingProduct.save();

            console.log(`Producto (Ref: ${existingProduct.reference}) actualizado en la DB.`);
          } else {
            console.log(`[Producto NUEVO] => Creando en DB con los siguientes datos:`);
            console.log(productData);

            // Descargar imágenes (máximo 16) si deseas
            const limitedImageUrls = productData.imageUrls.slice(0, 16);
            const totalImages = limitedImageUrls.length;
            try {
              for (let i = 0; i < totalImages; i++) {
                const imgUrl = limitedImageUrls[i];
                const filename = path.join(imagesFolder, `_ref_${productData.reference}_img_${i+1}_of_${totalImages}.jpg`);
                await downloadImage(imgUrl, filename);
              }
              console.log(`Imágenes descargadas para el producto: ${productData.title}`);
            } catch (imgErr) {
              console.error(`Error descargando imágenes para ${productData.title}:`, imgErr);
            }

            // Crear el producto
            const newProduct = await Product.create({
              title: productData.title,
              reference: productData.reference,
              description: productData.description,
              cleanUnitsPerPackage: productData.cleanUnitsPerPackage,
              cleanPackage: productData.cleanPackage,
              variations: productData.variations,
              price: productData.price,
              image_count: totalImages,
              warehouse: productData.warehouse,
              warehouseUrl: productData.warehouseUrl
            });
            console.log(`Producto ${newProduct.title} creado en la DB.`);

            // Asociar categorías y subcategorías (solo para productos nuevos)
            if (category) {
              await newProduct.addCategory(category);
              console.log(`Categoría (ID: ${fixedCategoryId}) asociada al producto ${newProduct.title}.`);
            }
            if (subcategory) {
              await newProduct.addSubcategory(subcategory);
              console.log(`Subcategoría (ID: ${fixedSubcategoryId}) asociada al producto ${newProduct.title}.`);
            }
          }
        } catch (errProd) {
          console.error('Error procesando producto:', productLink, errProd);
        }
      }

      // Volver a la página de subcategorías
      console.log('Regresando a la página de subcategorías para la siguiente categoría...');
      await page.goto(subcategoriasUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    }

    console.log("\nScraping completado. Cerrando navegador...");
    await browser.close();
  } catch (err) {
    console.error("Error general en el scraper:", err);
    await browser.close();
  }
}

module.exports = { scrapeBodegaManualLogin };

// Para ejecutar directamente, descomenta la siguiente línea:
// scrapeBodegaManualLogin();
