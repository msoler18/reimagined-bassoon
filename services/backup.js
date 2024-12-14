const axios = require('axios');
const cheerio = require('cheerio');
const puppeteer = require('puppeteer');
const { catalogosScrapingUrl } = require('../config/config');
const { log } = require('console');

async function scrapeProducts() {
  
  const browser = await puppeteer.launch({headless: false});
  const page = await browser.newPage();

  try {

    await page.goto(catalogosScrapingUrl, {waitUntil: 'networkidle2'});

    const categoryLinks = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.conte li a'), (element) => element.href)
    );

    for( const categoryLink of categoryLinks ) {
      
      await page.goto(categoryLink, {waitUntil:'networkidle2'});

      const productLinks = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.dataProd h2 a'), (element) => element.href)
      );

      for (const productLink of productLinks){

        await page.goto(productLink, {waitUntil: 'networkidle2'});

        const currentCategoryLink = categoryLink;

        const productData = await page.evaluate(() => {
          const title = document.querySelector('.infoProds- h2').innerHTML;
          const reference = document.querySelector('.infoProds- prodRef').innerHTML;
          const description = document.querySelector('.infoProds- prodDescr').innerHTML;
          const unitsPerPackage = document.querySelector('.infoProds- .tableEmbalaje > .table-list > tr:first-child > td:nth-child(2)').innerHTML
          const package = document.querySelector('.infoProds- .tableEmbalaje > .table-list > tr:nth-child(2) > td:nth-child(2)').innerHTML
          const variationsName = Array.from(document.querySelectorAll('.tablaInventarios table tr:nth-child(3) td:first-child'));
          const variationsQty = Array.from(document.querySelectorAll('.tablaInventarios table tr:nth-child(3) td:nth-child(2)'));
          const productCategory = currentCategoryLink;
          return { title, reference, description, unitsPerPackage, package, variationsName, variationsQty, productCategory};
        });

        console.log(productData);

        await page.goBack();

      }
      
    }

    await browser.close();
    
  } catch (error) {
    console.log('Error during scraping', error);
  }

}

scrapeProducts();

// module.exports = {
//   scrapeProducts,
// }
