require('dotenv').config({
  path: process.env.NODE_ENV === 'production' ? './.env.production' : './.env',
});

require('./models/associations');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const Product = require('./models/Product');
const Category = require('./models/Category');
const Subcategory = require('./models/Subcategory');

const productRoutes = require('./routes/products');
const authRoutes = require('./routes/auth');
const adminAuthRoutes = require('./routes/adminAuth');
const categoryRoutes = require('./routes/category');
const quotationRoutes = require('./routes/quotation');

const sequelize = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

const BASE_URL = process.env.BASE_URL;

app.use(cors());

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

/**
 * Note: The images route must be accessible from frontend as:
 * GET /api/images?reference=<productReference>
 */
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminAuthRoutes);
app.use('/api', categoryRoutes);
app.use('/api/quotation', quotationRoutes);


app.get('/sitemap.xml', async (req, res) => {
  try {
    const categories = await Category.findAll({
      attributes: ['slug', 'updatedAt'],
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

    categories.forEach((cat) => {
      const lastmod = cat.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/categoria/${cat.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.8</priority>\n`;
      xml += `  </url>\n\n`;
    });

    for (const subcat of subcategories) {
      const lastmod = subcat.updatedAt.toISOString().split('T')[0];

      const parentCat = categories.find((c) => c.id === subcat.categoryId);
    }
    const categoriesConId = await Category.findAll({
      attributes: ['id', 'slug', 'updatedAt'],
    });

    subcategories.forEach((subcat) => {
      const lastmod = subcat.updatedAt.toISOString().split('T')[0];
      const parent = categoriesConId.find((c) => c.id === subcat.categoryId);
      if (!parent) return; // Si por alguna razón no existe la categoría padre, saltamos

      const catSlug = parent.slug;
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/categoria/${catSlug}/${subcat.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>weekly</changefreq>\n`;
      xml += `    <priority>0.7</priority>\n`;
      xml += `  </url>\n\n`;
    });

    products.forEach((prod) => {
      const lastmod = prod.updatedAt.toISOString().split('T')[0];
      xml += `  <url>\n`;
      xml += `    <loc>${BASE_URL}/producto/${prod.slug}</loc>\n`;
      xml += `    <lastmod>${lastmod}</lastmod>\n`;
      xml += `    <changefreq>monthly</changefreq>\n`;
      xml += `    <priority>0.6</priority>\n`;
      xml += `  </url>\n\n`;
    });

    xml += `</urlset>`;

    res.header('Content-Type', 'application/xml');
    return res.send(xml);
  } catch (error) {
    console.error('Error generando sitemap:', error);
    return res.status(500).send('Error interno al generar sitemap');
  }
});

app.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);

  sequelize
    .authenticate()
    .then(() => {
      console.log('Connected to dataBase');
    })
    .catch(err => {
      console.error('Error trying to connect DB', err);
    });
});
