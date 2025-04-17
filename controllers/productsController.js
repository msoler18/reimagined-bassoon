const { Op }            = require('sequelize');
const sequelize          = require('../config/database');
const Product            = require('../models/Product');
const Category           = require('../models/Category');
const Subcategory        = require('../models/Subcategory');
const ProductCategory    = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const decorateWithPrices    = require('../utils/priceDecorator');
const decorateWithInventory = require('../utils/inventoryDecorator');
const decoratePromoOpcion    = require('../utils/promoOpcionDecorator');

const includeTaxonomy = [
  { model: Category,    through: ProductCategory,    attributes: ['name', 'slug'] },
  { model: Subcategory, through: ProductSubcategory, attributes: ['name', 'slug'] },
];

/* -------------------------------------------------- */
const applyDecorators = (product, isAuthenticated) => {
  // Inventario SIEMPRE
  let p = decorateWithInventory(product);
  p = decoratePromoOpcion(p); 
  if (isAuthenticated) p = decorateWithPrices(p, true);
  return p;
};

/* ------------- RANDOM PRODUCTS -------------------- */
const getRandomProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;

    let products = await Product.findAll({
      order: sequelize.literal('random()'),
      limit: 18,
    });

    products = products.map((p) => applyDecorators(p, isAuthenticated));
    res.json(products);
  } catch (err) {
    console.error('Error fetching random products:', err);
    res.status(500).send('Error fetching products');
  }
};

/* ------------- PRODUCT BY SLUG -------------------- */
const getProductBySlug = async (req, res) => {
  const { slug } = req.params;
  const isAuthenticated = !!req.user;

  try {
    let product = await Product.findOne({
      where: { slug },
      include: includeTaxonomy,
    });

    if (!product) return res.status(404).json({ message: 'Product not found' });

    product = applyDecorators(product, isAuthenticated);
    res.json(product);
  } catch (err) {
    console.error('Error fetching product:', err);
    res.status(500).json({ message: 'Error fetching product' });
  }
};

/* ------------- SEARCH PRODUCTS -------------------- */
const searchProducts = async (req, res) => {
  const { query } = req.query;
  const isAuthenticated = !!req.user;

  try {
    let products = await Product.findAll({
      where: {
        [Op.or]: [
          { title:      { [Op.iLike]: `%${query}%` } },
          { reference:  { [Op.iLike]: `%${query}%` } },
          { description:{ [Op.iLike]: `%${query}%` } },
        ],
      },
    });

    if (!products.length) {
      return res.status(404).json({ message: 'No products found' });
    }

    products = products.map((p) => applyDecorators(p, isAuthenticated));
    res.json(products);
  } catch (err) {
    console.error('Error searching products:', err);
    res.status(500).json({ message: 'Error searching products' });
  }
};

/* ------------- ALL PRODUCTS (PAGINATED) ----------- */
const getAllProducts = async (req, res) => {
  const { page = 1, limit = 10, order = '' } = req.query;
  const isAuthenticated = !!req.user;

  try {
    const offset = (page - 1) * limit;
    const { count, rows } = await Product.findAndCountAll({
      offset,
      limit: parseInt(limit, 10),
      order: order ? [[order, 'ASC']] : [],
      include: includeTaxonomy,
    });

    const products = rows.map((p) => applyDecorators(p, isAuthenticated));

    res.json({
      products,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page, 10),
    });
  } catch (err) {
    console.error('Error fetching all products:', err);
    res.status(500).json({ message: 'Error fetching products' });
  }
};

module.exports = {
  getRandomProducts,
  getProductBySlug,
  searchProducts,
  getAllProducts,
};
