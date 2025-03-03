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
const mainCategoryName = "variedades"
const categoryNumber = 1;
const subcategoryNumber = 1;
const catalogosScrapingUrl = "https://www.catalogospromocionales.com/Catalogo/Default.aspx?id=252&Page=1";
const catalogId = '252'; 
const hasCatalogId = true;
const wareHouse = 'Catalogos promocionales';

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

// Construir URL de la siguiente página utilizando catalogId y número de página
function getNextPageUrl(baseUrl, pageNumber) {
  const url = new URL(baseUrl);
  let newUrl;
  if (hasCatalogId) {
    url.searchParams.set('id', catalogId);
    url.searchParams.set('Page', pageNumber);
    newUrl = url.href;
  } else {
    newUrl = url
  }
  return newUrl;
}

async function scrapeProducts() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  try {
    let currentPageNumber = 1;
    let hasNextPage = true;

    while (hasNextPage) {
      const currentPageUrl = getNextPageUrl(catalogosScrapingUrl, currentPageNumber);
      console.log(`Navigating to page ${currentPageNumber}: ${currentPageUrl}`);
      
      try {
        await page.setUserAgent('Mozilla/5.0');
        await page.goto(currentPageUrl, { waitUntil: 'networkidle2', timeout: 60000 });

        // Scroll para cargar productos con lazy loading
        await autoScroll(page);

        // Obtener enlaces de productos en la página actual
        const productLinks = await page.evaluate(baseUrl => {
          const sanitizeUrl = (url) => {
            try {
              return new URL(url, baseUrl).href;
            } catch (error) {
              console.error('Invalid URL:', url);
              return null;
            }
          };
          return Array.from(document.querySelectorAll('.dataProd h3 a'))
            .map(element => sanitizeUrl(element.href))
            .filter(url => url);
        }, catalogosScrapingUrl);

        if (productLinks.length === 0) {
          console.log('No products found on this page. Stopping pagination.');
          break;
        }
        
        for (const productLink of productLinks) {
          if (!productLink) continue;

          try {
            await page.goto(productLink, { waitUntil: 'networkidle2', timeout: 60000 });

            const productDataRaw = await page.evaluate(() => {
              const getSafeText = selector => document.querySelector(selector)?.innerHTML || '';
              const title = getSafeText('div.prodsCol2 h2');
              const reference = getSafeText('p.prodRef');
              const description = getSafeText('p.prodDescr');
              const unitsPerPackage = getSafeText('.tableEmbalaje .table-list tr:first-child td:nth-child(2)');
              const package = getSafeText('.tableEmbalaje .table-list tr:nth-child(2) td:nth-child(2)');
              const variationsData = () => {
                const rows = document.querySelectorAll('table.tableInfoProd tr:nth-child(n+3)');
                const data = {};
                rows.forEach(row => {
                  const variationName = row.querySelector('td:first-child')?.textContent.trim();
                  const availableQuantity = row.querySelector('td:nth-child(2)')?.textContent.trim();
                  if (variationName && availableQuantity) {
                    data[variationName] = availableQuantity;
                  }
                });
                return data;
              };
              const imageUrls = Array.from(document.querySelectorAll('div#gal1 a img'))
                .map(anchor => anchor.getAttribute('src'))
                .filter(url => url)
                .map(url => url.startsWith('//') ? `https:${url}` : url);
              return { title, reference, description, unitsPerPackage, package, variationsData: variationsData(), imageUrls: imageUrls };
            });

            const cleanUnitsPerPackage = productDataRaw.unitsPerPackage.replace(/\D/g, '');
            const cleanPackage = parseDimensionsAndWeight(productDataRaw.package);

            const transformedTitle = transformTitleWithCategory(productDataRaw.title, mainCategoryName);

            const productData = {
              ...productDataRaw,
              title: transformedTitle,
              cleanUnitsPerPackage,
              cleanPackage,
              url: productLink
            };

            const totalImages = productData.imageUrls.length;

            const downloadPromises = productData.imageUrls.map((url, index) => {
              const formatProductTitle = formatProductTitleToImage(productData.title);
              const filename = path.join(imagesFolder, `_ref_${productDataRaw.reference}_img_${index + 1}_of_${totalImages}.jpg`);
              return downloadImage(url, filename);
            });

            try {
              await Promise.all(downloadPromises);
              console.log(`Images for product ${productData.title} downloaded successfully.`);
            } catch (error) {
              console.error(`Failed to download images for product ${productData.title}:`, error.message);
            }

            let product;

            const existingProduct = await Product.findOne({
              where: { 
                reference: productData.reference 
              }
            });

            if (existingProduct) {
              console.log(`Product ${productData.title} already exists. Skipping creation.`);
              product = existingProduct; // Asignar el producto existente
            } else {
              product = await Product.create({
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
            }

            //Procesar categorías y subcategorías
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
            await page.goBack();
          } catch (error) {
            console.error('Error processing product link', productLink, error);
          }
        }

        // Preparar para la siguiente página incrementando el número
        currentPageNumber += 1;
      } catch (error) {
        console.error('Error navigating to page', currentPageUrl, error);
        break;
      }
    }

    await browser.close();
  } catch (error) {
    console.error('Error during scraping', error);
  }
}

// Función para realizar el scroll automático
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
