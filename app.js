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
const sitemapRouter = require('./routes/sitemap');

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

app.use('/', sitemapRouter);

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
