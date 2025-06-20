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
const { parseCOPString, formatCOP } = require('../utils/priceHelpers');

const includeTaxonomy = [
  { model: Category,    through: ProductCategory,    attributes: ['name', 'slug'] },
  { model: Subcategory, through: ProductSubcategory, attributes: ['name', 'slug'] },
];

/* -------------------------------------------------- */
const applyDecorators = (product, isAuthenticated) => {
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
  const { query, limit = 0 } = req.query;
  const isAuthenticated = !!req.user;

  try {
    let products = await Product.findAll({
      where: {
        [Op.or]: [
          { title:       { [Op.iLike]: `%${query}%` } },
          { reference:   { [Op.iLike]: `%${query}%` } },
          { description: { [Op.iLike]: `%${query}%` } },
        ],
      },
    });

    products = products.map((p) => applyDecorators(p, isAuthenticated));

    const numericLimit = parseInt(limit, 10) || 0;
    if (numericLimit > 0) {
      products = products.slice(0, numericLimit);
    }

    res.json(products);
  } catch (err) {
    console.error('Error searching products:', err);
    res.status(500).json({ message: 'Error searching products' });
  }
};

/* ------------- ALL PRODUCTS (PAGINATED O BÚSQUEDA) ----------- */
const getAllProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      order = '',
      priceMin,
      priceMax,
      variations,
      search,            // <-- nuevo parámetro
    } = req.query;
    const isAuthenticated = !!req.user;

    // Si me llegó `search`, hago búsqueda y devuelvo TODO el conjunto filtrado
    if (search && search.trim().length > 0) {
      // dividir en palabras y armar AND de ORs
      const terms = search.trim().split(/\s+/);
      const whereSearch = {
        [Op.and]: terms.map((word) => ({
          [Op.or]: [
            { title:       { [Op.iLike]: `%${word}%` } },
            { reference:   { [Op.iLike]: `%${word}%` } },
            { description: { [Op.iLike]: `%${word}%` } },
          ],
        })),
      };

      const rows = await Product.findAll({
        where:   whereSearch,
        include: includeTaxonomy,
        order:   order ? [[order, 'ASC']] : [],
      });

      let products = rows.map((p) => applyDecorators(p, isAuthenticated));
      return res.json({
        products,
        totalPages: 1,
        currentPage: 1,
        totalCount: products.length,
      });
    }

    // Si no hay búsqueda, usar la lógica existente de paginación + filtros
    const rows = await Product.findAll({
      include: includeTaxonomy,
      order: order ? [[order, 'ASC']] : [],
    });
    let products = rows.map((p) => applyDecorators(p, isAuthenticated));

    // filtro por rango de precio
    if (priceMin != null || priceMax != null) {
      const min = parseInt(priceMin, 10) || 0;
      const max = parseInt(priceMax, 10) || Number.MAX_SAFE_INTEGER;
      products = products.filter((p) => {
        const num = parseCOPString(p.publicPrice || p.price?.Precio || '');
        return num >= min && num <= max;
      });
    }

    // filtro por variaciones
    if (variations) {
      const wanted = variations.split(',').map((v) => v.trim());
      products = products.filter((p) => {
        const keys = Array.isArray(p.variations)
          ? Object.keys(p.variations[0] || {})
          : Object.keys(p.variations || {});
        return wanted.some((v) => keys.includes(v));
      });
    }

    // paginación tradicional
    const total      = products.length;
    const totalPages = Math.ceil(total / limit);
    const currentPage= Math.max(parseInt(page, 10), 1);
    const start      = (currentPage - 1) * limit;
    const end        = start + parseInt(limit, 10);
    const paginated  = products.slice(start, end);

    return res.json({
      products: paginated,
      totalPages,
      currentPage,
      totalCount: total,
    });
  } catch (err) {
    console.error('Error fetching all products with filters:', err);
    res.status(500).json({ message: 'Error fetching products' });
  }
};

/**
 * GET /products/:slug/estimate
 * Query params: variation (string), quantity (number)
 * Responde { min, max } con strings COP formateadas.
 */
const estimateProduct = async (req, res) => {
  try {
    const { slug } = req.params;
    const { quantity = 1 } = req.query;

    // 1) Traer solo el producto
    const product = await Product.findOne({ where: { slug } });
    if (!product) return res.status(404).json({ message: 'Product not found' });

    // 2) Extraer el costo base (sin markup)
    const cost = parseCOPString(product.price?.Precio || '0');

    // 3) Parámetros de markup
    const MARKUP = parseFloat(process.env.PRICE_MARKUP_PERCENT || '0.20');  // 20%
    const EXTRA = 0.15;                                                    // 15%

    // 4) Calcular unitarios con markup
    const unitWithMarkup = cost * (1 + MARKUP);

    // 5) Cantidad efectiva
    const qty = Math.max(1, parseInt(quantity, 10));

    // 6) Rango mínimo y máximo
    const minTotal = unitWithMarkup * qty;
    const maxTotal = unitWithMarkup * (1 + EXTRA) * qty;

    // 7) Formatear e devolver
    return res.json({
      min: formatCOP(Math.round(minTotal)),
      max: formatCOP(Math.round(maxTotal)),
    });
  } catch (err) {
    console.error('Error estimating product:', err);
    res.status(500).json({ message: 'Error estimating product' });
  }
};

const getDealProducts = async (req, res) => {
  try {
    const isAuthenticated = !!req.user;
    const rows = await Product.findAll({
      where: { type: 'deal' },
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

module.exports = {
  getRandomProducts,
  getProductBySlug,
  searchProducts,
  getAllProducts,
  estimateProduct,
  getDealProducts
};
