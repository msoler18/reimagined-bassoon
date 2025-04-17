const { Op }           = require('sequelize');
const sequelize         = require('../config/database');
const Product           = require('../models/Product');
const Category          = require('../models/Category');
const Subcategory       = require('../models/Subcategory');
const ProductCategory   = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const decorateWithPrices = require('../utils/priceDecorator');

const includeTaxonomy = [
  { model: Category,    through: ProductCategory,    attributes: ['name', 'slug'] },
  { model: Subcategory, through: ProductSubcategory, attributes: ['name', 'slug'] },
];


const getRandomProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;

    let products = await Product.findAll({
      order: sequelize.literal('random()'),
      limit: 18,
    });

    if (isAuthenticated) {
      products = products.map((p) => decorateWithPrices(p, true));
    }

    res.json(products);
  } catch (err) {
    console.error('Error fetching random products:', err);
    res.status(500).send('Error fetching products');
  }
};

const getProductBySlug = async (req, res) => {
  const { slug } = req.params;
  const isAuthenticated = !!req.user;

  try {
    let product = await Product.findOne({
      where: { slug },
      include: includeTaxonomy,
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (isAuthenticated) {
      product = decorateWithPrices(product, true);
    }

    res.json(product);
  } catch (err) {
    console.error('Error fetching product:', err);
    res.status(500).json({ message: 'Error fetching product' });
  }
};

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

    if (isAuthenticated) {
      products = products.map((p) => decorateWithPrices(p, true));
    }

    res.json(products);
  } catch (err) {
    console.error('Error searching products:', err);
    res.status(500).json({ message: 'Error searching products' });
  }
};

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

    const products = isAuthenticated
      ? rows.map((p) => decorateWithPrices(p, true))
      : rows;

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
