const puppeteer = require('puppeteer');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const { catalogosCategories } = require('../config/config');

async function scrapeCategories() {
  const browser = await puppeteer.launch({headless:false});
  const page = await browser.newPage();


  try {
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3');
    await page.goto(catalogosCategories, { waitUntil:'networkidle2' });

    const categoriesData = await page.evaluate(() => {

      function decodeHtmlEntities(str) {
        const textArea = document.createElement('textarea');
        textArea.innerHTML = str;
        let decodedString = textArea.value;
        
        decodedString = decodedString.replace(/<br\s*\/?>/gi, ' ');

        return decodedString;
      }

      const categories = [];

      document.querySelectorAll('div.categoria').forEach(categoryElement => {
        let categoryName = categoryElement.querySelector('div.conte span').innerHTML;
        categoryName = decodeHtmlEntities(categoryName);
        let subcategories = Array.from(categoryElement.querySelectorAll('div.conte ul li a')).map(a => {
          return decodeHtmlEntities(a.innerText);
        });
        categories.push({ categoryName, subcategories });
      });

      return categories;

    });

    for(const category of categoriesData) {

      const[newCategory, created] = await Category.findOrCreate({
        where: { name: category.categoryName }
      })

      for(const subcategoryName of category.subcategories) {
        await Subcategory.findOrCreate({
          where: { name: subcategoryName, categoryId: newCategory.id },
          defaults: { categoryId: newCategory.id }
        })
      }
    }

    console.log('Categories and subcategories scraped and saved to database');
  } catch(error) {
    console.error('Error during scraping', error);
  } finally {
    await browser.close();
  }

}

module.exports = {
  scrapeCategories
}