const { Op } = require('sequelize');
const sequelize = require('../config/database');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const ProductCategory = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const decorateWithPrices = require('../utils/priceDecorator');
const decorateWithInventory = require('../utils/inventoryDecorator');
const decoratePromoOpcion = require('../utils/promoOpcionDecorator');
const { parseCOPString, formatCOP } = require('../utils/priceHelpers');

// --- BUENA PRÁCTICA: Definir los atributos que siempre queremos ---
const productAttributes = [
  'id', 'title', 'reference', 'description', 'variations', 'price', 
  'warehouse', 'type', 'slug', 'image_count', 'image_files' // <-- AÑADIDO 'image_files'
];

const includeTaxonomy = [
  { model: Category, through: ProductCategory, attributes: ['name', 'slug'] },
  { model: Subcategory, through: ProductSubcategory, attributes: ['name', 'slug'] },
];

const applyDecorators = (product, isAuthenticated) => {
  let p = decorateWithInventory(product);
  p = decoratePromoOpcion(p);
  if (isAuthenticated) p = decorateWithPrices(p, true);
  return p;
};

const getRandomProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;
    let products = await Product.findAll({
      attributes: productAttributes, // <-- AÑADIDO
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

const getProductBySlug = async (req, res) => {
  const { slug } = req.params;
  const isAuthenticated = !!req.user;
  try {
    let product = await Product.findOne({
      where: { slug },
      attributes: productAttributes, // <-- AÑADIDO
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

const searchProducts = async (req, res) => {
  const { query, limit = 0 } = req.query;
  const isAuthenticated = !!req.user;
  try {
    let products = await Product.findAll({
      where: {
        [Op.or]: [
          { title: { [Op.iLike]: `%${query}%` } },
          { reference: { [Op.iLike]: `%${query}%` } },
          { description: { [Op.iLike]: `%${query}%` } },
        ],
      },
      attributes: productAttributes, // <-- AÑADIDO
    });
    products = products.map((p) => applyDecorators(p, isAuthenticated));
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
        attributes: productAttributes, // <-- AÑADIDO
        include: includeTaxonomy,
        order: order ? [[order, 'ASC']] : [],
    };

    if (search && search.trim().length > 0) {
        const terms = search.trim().split(/\s+/);
        queryOptions.where = {
            [Op.and]: terms.map((word) => ({
                [Op.or]: [
                    { title: { [Op.iLike]: `%${word}%` } },
                    { reference: { [Op.iLike]: `%${word}%` } },
                    { description: { [Op.iLike]: `%${word}%` } },
                ],
            })),
        };
        const rows = await Product.findAll(queryOptions);
        let products = rows.map((p) => applyDecorators(p, isAuthenticated));
        return res.json({ products, totalPages: 1, currentPage: 1, totalCount: products.length });
    }

    // Si no es búsqueda, se traen todos y se filtran en memoria
    const rows = await Product.findAll(queryOptions);
    let products = rows.map((p) => applyDecorators(p, isAuthenticated));

    // ... (la lógica de filtrado en memoria se mantiene igual)
    if (priceMin != null || priceMax != null) {
      const min = parseInt(priceMin, 10) || 0;
      const max = parseInt(priceMax, 10) || Number.MAX_SAFE_INTEGER;
      products = products.filter((p) => {
        const num = parseCOPString(p.publicPrice || p.price?.Precio || '');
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

    const total = products.length;
    const totalPages = Math.ceil(total / limit);
    const currentPage = Math.max(parseInt(page, 10), 1);
    const start = (currentPage - 1) * limit;
    const end = start + parseInt(limit, 10);
    const paginated = products.slice(start, end);

    return res.json({ products: paginated, totalPages, currentPage, totalCount: total });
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
      attributes: productAttributes, // <-- AÑADIDO
      include: includeTaxonomy,
      order: [['id', 'ASC']],
    });
    const products = rows.map(p => applyDecorators(p, isAuthenticated));
    return res.json(products);
  } catch (err) {
    console.error('Error fetching deal products:', err);
    return res.status(500).json({ message: 'Error fetching deal products' });
  }
};

// estimateProduct no necesita los atributos, así que se queda igual
const estimateProduct = async (req, res) => {
    // ...
};

module.exports = {
  getRandomProducts,
  getProductBySlug,
  searchProducts,
  getAllProducts,
  estimateProduct,
  getDealProducts
};