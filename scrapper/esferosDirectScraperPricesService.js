'use strict';

const puppeteer = require('puppeteer');
const readline = require('readline');
const Product = require('../models/Product'); // Ajusta la ruta según tu estructura
const { transformTitleWithCategory } = require('../utils/transformTitle');
const parseDimensionsAndWeight = require('../utils/parseDimensions');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://esferos.com/account/login?return_url=%2Faccount';
const targetWarehouse = 'Boton Promo';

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
   EXTRAER PRECIO Y VARIACIONES (BOTON PROMO)
------------------------------------------------- */
/**
 * Extrae el precio y las variaciones de la página de detalle de un producto en Boton Promo.
 * - El precio se extrae del primer <span class="price"> dentro del contenedor
 *   <span class="price price--highlight price--large"> y se limpia usando una expresión regular para obtener solo el valor que comienza con "$".
 * - Las variaciones se extraen recorriendo los nodos de ".block-swatch-list .block-swatch",
 *   devolviendo un arreglo de objetos con la clave "Variedad" tal como se almacenan actualmente.
 */
async function extractPriceAndVariations_BotonPromo(page) {
  return await page.evaluate(() => {
    const getSafeText = selector => {
      const el = document.querySelector(selector);
      return el ? el.innerText.trim() : '';
    };

    // EXTRAER PRECIO:
    let rawPrice = '';
    const priceContainer = document.querySelector('span.price.price--highlight.price--large span.price');
    if (priceContainer) {
      rawPrice = priceContainer.innerText.trim();
      // Extraer solo la parte que empieza con "$" usando expresión regular
      const match = rawPrice.match(/\$[\d.,]+/);
      rawPrice = match ? match[0] : rawPrice.replace(/\s+/g, '');
    }
    const priceObject = { "Precio": rawPrice };

    // EXTRAER VARIACIONES:
    // Se recorren los elementos de variaciones en ".block-swatch-list .block-swatch"
    let variationsData = [];
    const swatches = document.querySelectorAll('.block-swatch-list .block-swatch');
    swatches.forEach(swatch => {
      const input = swatch.querySelector('input');
      if (input) {
        const value = input.getAttribute('value');
        if (value) {
          variationsData.push({ Variedad: value.trim() });
        }
      }
    });

    return { priceObject, variationsData };
  });
}

/* -------------------------------------------------
   FUNCIÓN PRINCIPAL: UPDATE DE PRODUCTOS BOTON PROMO
------------------------------------------------- */
/**
 * Flujo:
 * 1. Abre la página de login de Boton Promo y espera el login manual.
 * 2. Consulta la base de datos para obtener los productos cuyo warehouse es "Boton Promo".
 * 3. Para cada producto, visita la URL almacenada en warehouseUrl, extrae el precio y las variaciones y actualiza esos campos en la DB.
 */
async function scrapeBotonPromoManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Login manual
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador de Boton Promo.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés listo, presiona Enter para continuar...");

    // 2. Consultar la base de datos para obtener productos de Boton Promo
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

        const { priceObject, variationsData } = await extractPriceAndVariations_BotonPromo(page);

        console.log(`[MODO PRUEBA] Producto (Ref: ${product.reference}) se actualizaría con:`);
        console.log(`  Price: ${JSON.stringify(priceObject)}`);
        console.log(`  Variations: ${JSON.stringify(variationsData)}`);

        // Actualizar en la base de datos:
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

module.exports = { scrapeBotonPromoManualLogin };
