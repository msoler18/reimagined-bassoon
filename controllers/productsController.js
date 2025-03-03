const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Product  = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const ProductCategory = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const getRandomProducts = async (req, res) => {
  try {
    const products = await Product.findAll({
      order: sequelize.literal('random()'),
      limit:18
    });

    res.json(products);
  } catch (error) {
    console.error('Error Fetching random products:', error);
    res.status(500).send('Error fetching products');
  }
}

const getProductBySlug = async (req, res) => {
  const { slug } = req.params;

  try {
    
    const product = await Product.findOne({
      where: { slug },
      include: [
        {
          model: Category,
          through: ProductCategory, 
          attributes: ['name', 'slug'],
        },
        {
          model: Subcategory,
          through: ProductSubcategory, 
          attributes: ['name', 'slug'],
        }
      ]
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({ message: 'Error fetching product' });
  }
};

const searchProducts = async (req, res) => {
  const { query } = req.query;

  try {
    const products = await Product.findAll({
      where: {
        [Op.or]: [
          { title: { [Op.iLike]: `%${query}%` } },
          { reference: { [Op.iLike]: `%${query}%` } },
          { description: { [Op.iLike]: `%${query}%` } },
        ],
      },
    });

    if (products.length === 0) {
      return res.status(404).json({ message: 'No products found' });
    }

    res.json(products);
  } catch (error) {
    console.error('Error searching products:', error);
    res.status(500).json({ message: 'Error searching products' });
  }
};

const getAllProducts = async (req, res) => {
  const { page = 1, limit = 10, order = '' } = req.query;
  try {
    const offset = (page - 1) * limit;
    const { count, rows } = await Product.findAndCountAll({
      offset,
      limit: parseInt(limit),
      order: order ? [[order, 'ASC']] : [],
      include: [
        {
          model: Category,
          attributes: ['name', 'slug']
        },
        {
          model: Subcategory,
          attributes: ['name', 'slug']
        }
      ]
    });
    res.json({
      products: rows,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page)
    });
  } catch (error) {
    console.error('Error fetching all products:', error);
    res.status(500).json({ message: 'Error fetching products' });
  }
};



module.exports = { 
  getRandomProducts, 
  getProductBySlug,
  searchProducts,
  getAllProducts
}; 