const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const ProductCategory = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const { decorateWithPrices } = require('../utils/priceDecorator'); 
const decorateWithInventory = require('../utils/inventoryDecorator');
const decoratePromoOpcion = require('../utils/promoOpcionDecorator');
const { parseCOPString } = require('../utils/priceHelpers');
const { shuffleArray } = require('../utils/arrayUtils');
const { buildSynonymSearchConditions } = require('../utils/synonymUtils');
const { addNewBadge } = require('../utils/productDecorators');

const productAttributes = [
  'id', 'title', 'reference', 'description', 'variations', 'price',
  'warehouse', 'type', 'slug', 'image_count', 'image_files', 'createdAt'
];

const includeTaxonomy = [
  { model: Category, through: ProductCategory, attributes: ['id', 'name', 'slug'] },
  { model: Subcategory, through: ProductSubcategory, attributes: ['id', 'name', 'slug', 'categoryId'] },
];

const applyDecorators = async (product, isAuthenticated) => {
  let p = product;
  
  p = decorateWithInventory(p);
  p = decoratePromoOpcion(p);
  
  p = p.toJSON ? p.toJSON() : p;
  p = addNewBadge(p);
  
  if (isAuthenticated) {
    p = await decorateWithPrices(p);
  }
  return p;
};

const getRandomProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;
    const initialProducts = await Product.findAll({
      attributes: productAttributes,
      order: sequelize.literal('random()'),
      limit: 18,
    });
    const products = await Promise.all(initialProducts.map((p) => applyDecorators(p, isAuthenticated)));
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
      attributes: productAttributes,
      include: includeTaxonomy,
    });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    product = await applyDecorators(product, isAuthenticated);
    res.json(product);
  } catch (err) {
    console.error('Error fetching product:', err);
    res.status(500).json({ message: 'Error fetching product' });
  }
};

const searchProducts = async (req, res) => {
  const { query, limit = 0 } = req.query;
  const isAuthenticated = !!req.user;
  try {
    let initialProducts = await Product.findAll({
      where: buildSynonymSearchConditions(query),
      attributes: productAttributes,
    });
    let products = await Promise.all(initialProducts.map((p) => applyDecorators(p, isAuthenticated)));
    
    if (parseInt(limit, 10) > 0) {
      products = products.slice(0, parseInt(limit, 10));
    }
    res.json(products);
  } catch (err) {
    console.error('Error searching products:', err);
    res.status(500).json({ message: 'Error searching products' });
  }
};

const getAllProducts = async (req, res) => {
  try {
    const { page = 1, limit = 10, order = '', priceMin, priceMax, variations, search } = req.query;
    const isAuthenticated = !!req.user;

    const queryOptions = {
      attributes: productAttributes,
      include: includeTaxonomy,
      order: order ? [[order, 'ASC']] : [],
    };
    
    if (search && search.trim().length > 0) {
      const rows = await Product.findAll({
        where: buildSynonymSearchConditions(search),
        attributes: productAttributes,
        include: includeTaxonomy,
      });
      let products = await Promise.all(rows.map((p) => applyDecorators(p, isAuthenticated)));
      return res.json({ products, totalPages: 1, currentPage: 1, totalCount: products.length });
    }

    const { count, rows } = await Product.findAndCountAll({
      ...queryOptions,
      limit: parseInt(limit, 10),
      offset: (parseInt(page, 10) - 1) * parseInt(limit, 10)
    });
    let products = await Promise.all(rows.map((p) => applyDecorators(p, isAuthenticated)));

    if (isAuthenticated && (priceMin != null || priceMax != null)) {
      const min = parseInt(priceMin, 10) || 0;
      const max = parseInt(priceMax, 10) || Number.MAX_SAFE_INTEGER;
      products = products.filter((p) => {
        const num = parseCOPString(p.publicPrice || '0');
        return num >= min && num <= max;
      });
    }

    if (variations) {
      const wanted = variations.split(',').map((v) => v.trim());
      products = products.filter((p) => {
        const keys = Array.isArray(p.variations)
          ? Object.keys(p.variations[0] || {})
          : Object.keys(p.variations || {});
        return wanted.some((v) => keys.includes(v));
      });
    }

    const total = count; 
    const totalPages = Math.ceil(total / limit);
    const currentPage = Math.max(parseInt(page, 10), 1);

    return res.json({ products: products, totalPages, currentPage, totalCount: total });
  } catch (err) {
    console.error('Error fetching all products with filters:', err);
    res.status(500).json({ message: 'Error fetching products' });
  }
};

const getDealProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;
    const rows = await Product.findAll({
      where: { type: 'deal' },
      attributes: productAttributes,
      include: includeTaxonomy,
      order: [['id', 'ASC']],
    });
    const products = await Promise.all(rows.map(p => applyDecorators(p, isAuthenticated)));
    return res.json(products);
  } catch (err) {
    console.error('Error fetching deal products:', err);
    return res.status(500).json({ message: 'Error fetching deal products' });
  }
};

const estimateProduct = async (req, res) => {
};

module.exports = {
  getRandomProducts,
  getProductBySlug,
  searchProducts,
  getAllProducts,
  estimateProduct,
  getDealProducts
};