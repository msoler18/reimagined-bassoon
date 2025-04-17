'use strict';

const puppeteer = require('puppeteer');
const readline = require('readline');
const Product = require('../models/Product'); // Ajusta la ruta según tu estructura
const { transformTitleWithCategory } = require('../utils/transformTitle');
const parseDimensionsAndWeight = require('../utils/parseDimensions');

/* -------------------------------------------------
   CONFIGURACIÓN
------------------------------------------------- */
const loginUrl = 'https://www.promoopcioncolombia.co/index.php';
const targetWarehouse = 'PromoOpcion';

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
   EXTRAER PRECIO Y VARIACIONES (PROMOOPCION)
------------------------------------------------- */
async function extractPriceAndVariations_PromoOpcion(page) {
  return await page.evaluate(() => {
    // Función auxiliar para obtener texto
    const getSafeText = selector => {
      const el = document.querySelector(selector);
      return el ? el.innerText.trim() : '';
    };

    // EXTRAER PRECIO:
    let priceObject = {};
    const priceContainer = document.querySelector('div.col-md-12.price');
    if (priceContainer) {
      // Buscar si existe un bloque que contenga "Precio base:"
      const baseBlock = Array.from(priceContainer.querySelectorAll('div')).find(div =>
        div.innerText.includes('Precio base:')
      );
      if (baseBlock) {
        const spans = baseBlock.querySelectorAll('span');
        let rawPrice = '';
        spans.forEach(span => {
          const text = span.innerText;
          if (text && text.includes('$') && !rawPrice) {
            rawPrice = text.trim();
          }
        });
        const match = rawPrice.match(/\$[\d,\.]+/);
        rawPrice = match ? match[0] : rawPrice.replace(/\s+/g, '');
        priceObject = { "Precio": rawPrice };
      } else {
        const strongElement = priceContainer.querySelector('h5 strong');
        if (strongElement) {
          let rawPrice = strongElement.innerText.trim();
          const match = rawPrice.match(/\$[\d,\.]+/);
          rawPrice = match ? match[0] : rawPrice.replace(/\s+/g, '');
          priceObject = { "Precio": rawPrice };
        }
      }
    }

    // EXTRAER VARIACIONES:
    // Se busca en la tabla con clase "table table-striped"
    const variationsData = {};
    const rows = document.querySelectorAll('table.table-striped tbody tr');
    // Suponemos que la primera fila es el encabezado, la omitimos
    rows.forEach((row, index) => {
      if(index === 0) return;
      // Obtener la celda de color (suponemos que tiene la clase "colors")
      let color = '';
      const colorCell = row.querySelector('td.colors');
      if (colorCell) {
        const a = colorCell.querySelector('a');
        if (a && a.getAttribute('title')) {
          color = a.getAttribute('title').trim();
        } else {
          // Si no, obtenemos el color desde el <li> y usamos un mapeo
          const li = colorCell.querySelector('li.color');
          if (li) {
            const bg = li.style.background.trim().toLowerCase();
            const colorMapping = {
              "#23509e": "Azul",
              "#ff6600": "Naranja",
              "#fa0808": "Rojo"
              // Agrega más mapeos si es necesario
            };
            color = colorMapping[bg] || bg;
          }
        }
      }
      // Obtener la cantidad. Se asume que la columna "Bodega" es la cuarta celda (índice 3)
      const tds = row.querySelectorAll('td');
      let quantity = '';
      if (tds.length >= 4) {
        quantity = tds[3].innerText.trim();
      }
      if (color && quantity) {
        variationsData[color] = quantity;
      }
    });

    return { priceObject, variationsData };
  });
}

/* -------------------------------------------------
   FUNCIÓN PRINCIPAL: UPDATE DE PRODUCTOS PROMOOPCION
------------------------------------------------- */
/**
 * Flujo:
 * 1. Abre la página de login de PromoOpcion y espera el login manual.
 * 2. Consulta la base de datos para obtener los productos con warehouse = "PromoOpcion".
 * 3. Para cada producto, visita su URL (warehouseUrl), extrae el precio y las variaciones y actualiza esos campos en la DB.
 * 4. Inicialmente, se imprimen en consola los datos extraídos (modo de prueba).
 */
async function scrapePromoOpcionManualLogin() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  try {
    // 1. Abrir la página de login y esperar el login manual.
    console.log(`Abriendo la página de login: ${loginUrl}`);
    await page.goto(loginUrl, { waitUntil: 'networkidle2', timeout: 60000 });
    console.log("Inicia sesión manualmente en el navegador de PromoOpcion.");
    await waitForUserInput("Cuando hayas iniciado sesión y estés listo, presiona Enter para continuar...");

    // 2. Consultar la base de datos para obtener productos con warehouse = "PromoOpcion"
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

        const { priceObject, variationsData } = await extractPriceAndVariations_PromoOpcion(page);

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

module.exports = { scrapePromoOpcionManualLogin };
