'use strict';

const puppeteer = require('puppeteer');
const readline = require('readline');
const Product = require('../models/Product'); // Asegúrate de la ruta correcta
const { transformTitleWithCategory } = require('../utils/transformTitle');
const parseDimensionsAndWeight = require('../utils/parseDimensions');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://marpicopromocionales.com/#/auth/login';
const targetWarehouse = 'Marpico';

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
   EXTRAER PRECIO Y VARIACIONES (MARPICO)
------------------------------------------------- */
/**
 * Extrae el precio y las variaciones de la página de detalle de un producto.
 * Para el precio, se toma el texto del primer <b> dentro de un <p class="h5"> y se limpia.
 * Para las variaciones, se recorren los elementos de la lista de detalles (los <li> dentro de .col-md-12 .card ul).
 */
async function extractPriceAndVariations(page) {
  return await page.evaluate(() => {
    const getSafeText = selector => {
      const el = document.querySelector(selector);
      return el ? el.innerText.trim() : '';
    };

    // EXTRAER PRECIO:
    // Buscamos el primer <b> dentro de un <p class="h5">
    let rawPrice = '';
    const priceElement = document.querySelector('p.h5 b');
    if (priceElement) {
      rawPrice = priceElement.innerText.trim();
      // Eliminar espacios intermedios: " $ 8.990 " => "$8.990"
      rawPrice = rawPrice.replace(/\s+/g, '');
    }
    const priceObject = { "Precio": rawPrice };

    // EXTRAER VARIACIONES:
    // Recorremos cada lista dentro de .col-md-12 .card ul
    let variationsData = [];
    const lists = document.querySelectorAll('.col-md-12 .card ul');
    lists.forEach(ul => {
      let itemData = {};
      const items = ul.querySelectorAll('.list-group-item');
      items.forEach(li => {
        const keyText = li.childNodes[0]?.textContent?.trim() || "";
        const boldElement = li.querySelector('b');
        if (keyText && boldElement) {
          let key = keyText.replace(/:$/, "").trim();
          key = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
          let value = boldElement.innerText.trim();
          itemData[key] = value;
        }
        // Caso especial para color si hay botón con fondo
        const colorButton = li.querySelector('button[style*="background"]');
        if (keyText.toLowerCase() === "color" && colorButton) {
          itemData["Color"] = colorButton.style.background;
        }
      });
      if (Object.keys(itemData).length > 0) {
        variationsData.push(itemData);
      }
    });

    return { priceObject, variationsData };
  });
}

/* -------------------------------------------------
   FUNCIÓN PRINCIPAL: UPDATE DE PRODUCTOS MARPICO (Marpico)
------------------------------------------------- */
/**
 * Flujo:
 * 1. Abre la página de login de Marpico y espera el login manual.
 * 2. Consulta la base de datos para obtener los productos cuyo warehouse es "Marpico".
 * 3. Para cada producto, visita su warehouseUrl, extrae el precio y las variaciones y actualiza esos campos en la base de datos.
 *    Inicialmente, se imprime en consola lo que se actualizaría (modo de prueba).
 */
async function scrapeMarpicoManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Login manual
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador de Marpico.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés listo, presiona Enter para continuar...");

    // 2. Consultar la base de datos para obtener productos de Marpico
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

        // Extraer precio y variaciones
        const { priceObject, variationsData } = await extractPriceAndVariations(page);

        console.log(`[MODO PRUEBA] Producto (Ref: ${product.reference}) se actualizaría con:`);
        console.log(`  Price: ${JSON.stringify(priceObject)}`);
        console.log(`  Variations: ${JSON.stringify(variationsData)}`);

        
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

module.exports = { scrapeMarpicoManualLogin };
