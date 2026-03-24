const { Product, Category, Subcategory } = require('../models/associations');
const AdminImageService = require('../sync/services/AdminImageService');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const slugify = require('slugify');

exports.getAllProducts = async (req, res) => {
  const { page = 1, limit = 40 } = req.query;
  const offset = (page - 1) * limit;

  try {
    const { count, rows } = await Product.findAndCountAll({
      attributes: ['id', 'title', 'reference', 'slug', 'warehouse'],
      limit,
      offset,
      order: [['id', 'DESC']],
      include: [
        { model: Category, attributes: ['id', 'name'], through: { attributes: [] } },
        { model: Subcategory, attributes: ['id', 'name'], through: { attributes: [] } },
      ],
    });

    res.json({
      products: rows,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page, 10),
      totalCount: count,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching products', error: error.message });
  }
};

exports.getProductById = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [
        { model: Category, attributes: ['id', 'name'], through: { attributes: [] } },
        { model: Subcategory, attributes: ['id', 'name'], through: { attributes: [] } },
      ],
    });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching product', error: error.message });
  }
};

exports.createProduct = async (req, res) => {
  const { title, reference, description, price, variations, categories, subcategories } = req.body;

  try {
    // 1. Procesar y subir las imágenes nuevas
    const image_files = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const fileName = await AdminImageService.processAndUploadFromFileBuffer(file.buffer, reference);
        if (fileName) {
          image_files.push(fileName);
        }
      }
    }

    // 2. Crear el producto en la base de datos
    const newProduct = await Product.create({
      title,
      reference,
      description,
      price: price ? JSON.parse(price) : null,
      variations: variations ? JSON.parse(variations) : null,
      image_files,
      image_count: image_files.length,
      slug: slugify(title || reference, { lower: true, strict: true }),
      warehouse: 'En-stock' // O el valor que desees por defecto
    });

    // 3. Asociar categorías y subcategorías
    if (categories) await newProduct.setCategories(JSON.parse(categories));
    if (subcategories) await newProduct.setSubcategories(JSON.parse(subcategories));

    res.status(201).json(newProduct);
  } catch (error) {
    res.status(500).json({ message: 'Error creating product', error: error.message });
  }
};

exports.updateProduct = async (req, res) => {
  const { id } = req.params;
  const { title, reference, description, price, variations, categories, subcategories, existingImages } = req.body;

  try {
    const product = await Product.findByPk(id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // 1. Manejar imágenes: eliminar las que ya no están y subir las nuevas
    const existingImagesParsed = existingImages ? JSON.parse(existingImages) : [];
    const imagesToDelete = product.image_files.filter(img => !existingImagesParsed.includes(img));
    
    for (const img of imagesToDelete) {
      await AdminImageService.deleteImageFromS3(img);
    }
    
    const newUploadedFiles = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const fileName = await AdminImageService.processAndUploadFromFileBuffer(file.buffer, reference);
        if (fileName) newUploadedFiles.push(fileName);
      }
    }

    const finalImageFiles = [...existingImagesParsed, ...newUploadedFiles];

    // 2. Actualizar el producto
    await product.update({
      title,
      reference,
      description,
      price: price ? JSON.parse(price) : product.price,
      variations: variations ? JSON.parse(variations) : product.variations,
      image_files: finalImageFiles,
      image_count: finalImageFiles.length,
      slug: slugify(title || reference, { lower: true, strict: true }),
    });

    // 3. Actualizar asociaciones
    if (categories) await product.setCategories(JSON.parse(categories));
    if (subcategories) await product.setSubcategories(JSON.parse(subcategories));
    
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: 'Error updating product', error: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    // 1. Eliminar imágenes de S3
    if (product.image_files && product.image_files.length > 0) {
      for (const img of product.image_files) {
        await AdminImageService.deleteImageFromS3(img);
      }
    }

    // 2. Eliminar producto de la base de datos
    await product.destroy();

    res.status(204).send(); // 204 No Content
  } catch (error) {
    res.status(500).json({ message: 'Error deleting product', error: error.message });
  }
};

exports.getTaxonomies = async (req, res) => {
  try {
      const categories = await Category.findAll({
          include: {
              model: Subcategory,
              as: 'subcategories',
              attributes: ['id', 'name']
          },
          order: [['name', 'ASC'], [{model: Subcategory, as: 'subcategories'},'name', 'ASC']]
      });
      res.json(categories);
  } catch (error) {
      res.status(500).json({ message: 'Error fetching taxonomies', error: error.message });
  }
};

exports.searchProducts = async (req, res) => {
  const { page = 1, limit = 40, search, warehouse, category } = req.query;
  const offset = (page - 1) * limit;

  try {
    const whereConditions = {};
    
    if (search) {
      whereConditions[Op.or] = [
        { title: { [Op.iLike]: `%${search}%` } },
        { reference: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } }
      ];
    }
    
    if (warehouse) {
      whereConditions.warehouse = { [Op.iLike]: `%${warehouse}%` };
    }

    const includeConditions = [
      { 
        model: Category, 
        attributes: ['id', 'name'], 
        through: { attributes: [] },
        ...(category ? { where: { name: { [Op.iLike]: `%${category}%` } } } : {})
      },
      { 
        model: Subcategory, 
        attributes: ['id', 'name'], 
        through: { attributes: [] } 
      }
    ];

    const { count, rows } = await Product.findAndCountAll({
      attributes: ['id', 'title', 'reference', 'slug', 'warehouse'],
      where: whereConditions,
      limit,
      offset,
      order: [['id', 'DESC']],
      include: includeConditions,
      distinct: true
    });

    res.json({
      products: rows,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page, 10),
      totalCount: count,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error searching products', error: error.message });
  }
};

exports.getFilterOptions = async (req, res) => {
  try {
    const warehouses = await Product.findAll({
      attributes: ['warehouse'],
      group: ['warehouse'],
      raw: true
    });

    const categories = await Category.findAll({
      attributes: ['id', 'name'],
      order: [['name', 'ASC']]
    });

    res.json({
      warehouses: warehouses.map(w => w.warehouse).filter(Boolean),
      categories
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching filter options', error: error.message });
  }
};

/**
 * Resumen para comprobar si los productos tienen filas en ProductCategories (lo que muestra el admin).
 */
exports.getCategoryAudit = async (req, res) => {
  try {
    const [[totals]] = await sequelize.query(`
      SELECT
        (SELECT COUNT(*)::int FROM "Products") AS "totalProducts",
        (SELECT COUNT(DISTINCT "ProductId")::int FROM "ProductCategories") AS "productsWithCategory"
    `);
    const without = totals.totalProducts - totals.productsWithCategory;
    res.json({
      totalProducts: totals.totalProducts,
      productsWithAtLeastOneCategory: totals.productsWithCategory,
      productsWithoutCategory: Math.max(0, without),
      hint: 'Si withoutCategory es alto, ejecuta sync de la bodega tras corregir mapeos; productos viejos no se actualizan solos.',
    });
  } catch (error) {
    res.status(500).json({ message: 'Error en auditoría de categorías', error: error.message });
  }
};