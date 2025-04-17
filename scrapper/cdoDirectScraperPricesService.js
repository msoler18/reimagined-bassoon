'use strict';

const puppeteer = require('puppeteer');
const readline = require('readline');
const Product = require('../models/Product'); // Ajusta la ruta según tu estructura
const { transformTitleWithCategory } = require('../utils/transformTitle');
const parseDimensionsAndWeight = require('../utils/parseDimensions');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://colombia.cdopromocionales.com/users/sign_in';
const targetWarehouse = 'CDO promocionales';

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
   EXTRAER PRECIO Y VARIACIONES (CDO PROMOCIONALES)
------------------------------------------------- */
/**
 * Extrae el precio y las variaciones de la página de detalle de un producto de CDO promocionales.
 * - El precio se extrae del primer <span class="value"> dentro del <div class="price list-price"> y se limpia (ejemplo: "$27.630,00").
 * - Las variaciones se extraen recorriendo la tabla con clase "stock": para cada fila con clase "variant" se toma el color (a partir del atributo title en <a> dentro de td.color-container)
 *   y la cantidad en stock (del td con clase "stock-existent").
 */
async function extractPriceAndVariations_CDO(page) {
  return await page.evaluate(() => {
    const getSafeText = selector => {
      const el = document.querySelector(selector);
      return el ? el.innerText.trim() : '';
    };

    // EXTRAER PRECIO:
    let rawPrice = '';
    const priceElement = document.querySelector('div.price.list-price span.value');
    if (priceElement) {
      rawPrice = priceElement.innerText.trim();
      rawPrice = rawPrice.replace(/\*/g, '').replace(/\s+/g, '');
    }
    const priceObject = { "Precio": rawPrice };

    // EXTRAER VARIACIONES:
    // Se recorren las filas del <table class="stock"> en el <tbody> con cada fila de clase "variant"
    const variationsData = {};
    const rows = document.querySelectorAll('table.stock tbody tr.variant');
    rows.forEach(row => {
      // El color se extrae del <a> dentro de td.color-container
      const a = row.querySelector('td.color-container a');
      let color = a ? a.getAttribute('title') : '';
      if (color) color = color.trim();
      // La cantidad en stock se obtiene del td con clase "stock-existent"
      const stockCell = row.querySelector('td.stock-existent');
      let stock = stockCell ? stockCell.innerText.trim() : '';
      if (color && stock) {
        variationsData[color] = stock;
      }
    });

    return { priceObject, variationsData };
  });
}

/* -------------------------------------------------
   FUNCIÓN PRINCIPAL: UPDATE DE PRODUCTOS CDO PROMOCIONALES
------------------------------------------------- */
/**
 * Flujo:
 * 1. Abre la página de login de CDO promocionales y espera a que inicies sesión manualmente.
 * 2. Consulta la base de datos para obtener los productos cuyo warehouse es "CDO promocionales".
 * 3. Para cada producto, visita la URL almacenada en warehouseUrl, extrae el precio y las variaciones y actualiza esos campos en la base de datos.
 * 4. Inicialmente, se imprime en consola lo que se actualizaría (modo de prueba).
 */
async function scrapeCDOPromocionalesManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Abrir la página de login y esperar el login manual
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador de CDO promocionales.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés listo, presiona Enter para continuar...");

    // 2. Consultar la base de datos para obtener productos de CDO promocionales
    const products = await Product.findAll({
      where: { warehouse: targetWarehouse }
    });
    console.log(`Se encontraron ${products.length} productos con warehouse "${targetWarehouse}".`);

    // 3. Recorrer cada producto y actualizar price y variations
    for (const product of products) {
      const url = product.warehouseUrl;
      console.log(`\nProcesando producto (Ref: ${product.reference}) - URL: ${url}`);
      try {
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
        await delay(2000);
        await autoScroll(page);

        const { priceObject, variationsData } = await extractPriceAndVariations_CDO(page);

        // Modo de prueba: imprimir lo que se actualizará
        console.log(`[MODO PRUEBA] Producto (Ref: ${product.reference}) se actualizaría con:`);
        console.log(`  Price: ${JSON.stringify(priceObject)}`);
        console.log(`  Variations: ${JSON.stringify(variationsData)}`);
        //https://esferos.com/account/login?return_url=%2Faccount
        
        product.price = priceObject;
        product.variations = variationsData;
        await product.save();
        console.log(`[ACTUALIZADO] Producto (Ref: ${product.reference}) actualizado en la DB.`);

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

module.exports = { scrapeCDOPromocionalesManualLogin };
