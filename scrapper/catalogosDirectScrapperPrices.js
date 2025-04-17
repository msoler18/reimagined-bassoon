'use strict';

const puppeteer = require('puppeteer');
const readline = require('readline');
const Product = require('../models/Product'); // Asegúrate de que la ruta sea correcta
const parseDimensionsAndWeight = require('../utils/parseDimensions');
const { transformTitleWithCategory } = require('../utils/transformTitle');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://www.catalogospromocionales.com/contenido/login.aspx';
const subcategoriasUrl = 'https://www.catalogospromocionales.com/seccion/subcategorias.html';

// Datos fijos para identificar el warehouse
const targetWarehouse = 'Catalogos promocionales';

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

/* -------------------------------------------------
   EXTRAER DETALLES DEL PRODUCTO (PRICE Y VARIATIONS)
------------------------------------------------- */
async function extractProductDetails(page) {
  return await page.evaluate(() => {
    const getSafeText = selector => document.querySelector(selector)?.innerText.trim() || '';

    // Extraer precio: buscamos la fila que tenga "Precio" en el primer <td>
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

      // Dividir el contenido por saltos de línea y tomar solo la primera línea que contenga "$"
      const lines = priceTd.innerText.split('\n').map(l => l.trim()).filter(l => l);
      let validLine = lines.find(line => line.includes('$')) || lines[0];
      const tokens = validLine.split(' ');
      validLine = tokens.find(token => token.includes('$')) || validLine;
      return { Precio: validLine };
    }

    const priceObject = getPriceObject();

    // Extraer variaciones desde la tabla tableInfoProd (filas desde la 3 en adelante)
    const variationsData = {};
    const varRows = document.querySelectorAll('table.tableInfoProd tr:nth-child(n+3)');
    varRows.forEach(row => {
      const varName = row.querySelector('td:first-child')?.innerText.trim();
      const varQuantity = row.querySelector('td:nth-child(2)')?.innerText.trim();
      if (varName && varQuantity) {
        variationsData[varName] = varQuantity;
      }
    });

    return { priceObject, variationsData };
  });
}

/* -------------------------------------------------
   FUNCIÓN PRINCIPAL: UPDATE DE PRODUCTOS
------------------------------------------------- */
/**
 * La función scrapeBodegaManualLogin consulta en la base de datos los productos cuyo warehouse es
 * "Catalogos promocionales", visita cada URL (almacenada en warehouseUrl) y actualiza sus campos price y variations.
 * Se inicia con un login manual.
 */
async function scrapeBodegaManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Abrir la página de login y permitir el login manual
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador abierto.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés en la página de subcategorías, presiona Enter para continuar...");

    // 2. Consultar la base de datos para obtener los productos del warehouse "Catalogos promocionales"
    const products = await Product.findAll({
      where: { warehouse: targetWarehouse }
    });
    console.log(`Se encontraron ${products.length} productos del warehouse "${targetWarehouse}".`);

    // 3. Recorrer cada producto y actualizar price y variations
    for (const product of products) {
      const url = product.warehouseUrl;
      console.log(`\nProcesando producto (Ref: ${product.reference}) en URL: ${url}`);
      try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
        await delay(2000);
        await autoScroll(page);

        const { priceObject, variationsData } = await extractProductDetails(page);

        // Actualizar producto: solo price y variations
        product.price = priceObject;
        product.variations = variationsData;
        await product.save();
        console.log(`Producto (Ref: ${product.reference}) actualizado: Precio: ${JSON.stringify(priceObject)}, Variaciones: ${JSON.stringify(variationsData)}`);
      } catch (errProd) {
        console.error(`Error actualizando producto (Ref: ${product.reference}) en URL: ${url}`, errProd);
      }
    }

    console.log("Actualización de productos completada. Cerrando navegador...");
    await browser.close();
  } catch (err) {
    console.error("Error general en la actualización:", err);
    await browser.close();
  }
}

module.exports = { scrapeBodegaManualLogin };
