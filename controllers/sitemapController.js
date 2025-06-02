const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');

const BASE_URL = process.env.BASE_URL;

const generateSitemap = async (req, res) => {
  try {
    const categoriesConId = await Category.findAll({
      attributes: ['id', 'slug', 'updatedAt'],
      order: [['updatedAt', 'DESC']],
    });

    const subcategories = await Subcategory.findAll({
      attributes: ['slug', 'updatedAt', 'categoryId'],
      order: [['updatedAt', 'DESC']],
    });

    const products = await Product.findAll({
      attributes: ['slug', 'updatedAt'],
      order: [['updatedAt', 'DESC']],
    });

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    const lastmodHome = new Date().toISOString().split('T')[0];
    xml += `  <url>\n`;
    xml += `    <loc>${BASE_URL}/</loc>\n`;
    xml += `    <lastmod>${lastmodHome}</lastmod>\n`;
    xml += `    <changefreq>daily</changefreq>\n`;
    xml += `    <priority>1.0</priority>\n`;
    xml += `  </url>\n\n`;

    categoriesConId.forEach(cat => {
      const lastmod = cat.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/categorias/${cat.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.8</priority>\n`;
      xml += `  </url>\n\n`;
    });

    subcategories.forEach(subcat => {
      const lastmod = subcat.updatedAt.toISOString().split('T')[0];
      const parent = categoriesConId.find(c => c.id === subcat.categoryId);
      if (!parent) return;
      const catSlug = parent.slug;
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/categorias/${catSlug}/${subcat.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.7</priority>\n`;
      xml += `  </url>\n\n`;
    });

    products.forEach(prod => {
      const lastmod = prod.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/productos/${prod.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>monthly</changefreq>\n`;
      xml += `    <priority>0.6</priority>\n`;
      xml += `  </url>\n\n`;
    });

    xml += `</urlset>`;

    res.header('Content-Type', 'application/xml');
    return res.send(xml);
  } catch (error) {
    console.error('Generate sitemap error:', error);
    return res.status(500).send('Internal error to generate sitemap');
  }
};

module.exports = { generateSitemap };
