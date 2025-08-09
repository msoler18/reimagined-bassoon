const { Op } = require('sequelize');
const Category = require('../models/Category');
const Subcategory = require('../models/Subcategory');
const Product = require('../models/Product');
const ProductCategory = require('../models/ProductCategory');
const ProductSubcategory = require('../models/ProductSubcategory');

const decorateWithInventory = require('../utils/inventoryDecorator');
const decoratePromoOpcion = require('../utils/promoOpcionDecorator');
const { decorateWithPrices } = require('../utils/priceDecorator'); // Ahora es una función async

const getCategoriesWithSubcategories = async (req, res) => {
  try {
    const categories = await Category.findAll({
      include: {
        model: Subcategory,
        as: 'subcategories',
        order: [['name', 'ASC']],
      },
      order: [['name', 'ASC']],
    });

    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).send('Error fetching categories');
  }
};

const getPaginatedProductsBySlug = async (req, res) => {
  const { categorySlug, subcategorySlug } = req.params;
  const { page = 1, limit = 10 } = req.query;
  const isAuthenticated = !!req.user;

  try {
    const category = await Category.findOne({ where: { slug: categorySlug } });
    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    let subcategoryCondition = {};
    if (subcategorySlug) {
      const subcategory = await Subcategory.findOne({
        where: { slug: subcategorySlug, categoryId: category.id },
      });
      if (!subcategory) {
        return res.status(404).json({ message: 'Subcategory not found' });
      }
      subcategoryCondition = { id: subcategory.id };
    }

    const offset = (page - 1) * limit;
    const { count, rows } = await Product.findAndCountAll({
      include: [
        {
          model: Category,
          where: { id: category.id },
          through: { model: ProductCategory, attributes: [] },
        },
        {
          model: Subcategory,
          where: subcategoryCondition,
          through: { model: ProductSubcategory, attributes: [] },
          required: !!subcategorySlug,
        },
      ],
      limit: parseInt(limit, 10),
      offset,
      distinct: true,
    });

    // --- APLICAR DECORADORES ---
    let products = rows.map((product) => {
      let p = decorateWithInventory(product);
      p = decoratePromoOpcion(p);
      return p;
    });

    if (isAuthenticated) {
      // <-- CAMBIO: Usar Promise.all para manejar el decorador asíncrono
      products = await Promise.all(products.map(product => decorateWithPrices(product)));
    }

    return res.json({
      products,
      totalCount: count,
      currentPage: parseInt(page, 10),
      totalPages: Math.ceil(count / limit),
    });
  } catch (error) {
    console.error('Error fetching paginated products:', error);
    res.status(500).json({
      message: 'Error fetching paginated products',
      error: error.message,
    });
  }
};

module.exports = {
  getCategoriesWithSubcategories,
  getPaginatedProductsBySlug,
};