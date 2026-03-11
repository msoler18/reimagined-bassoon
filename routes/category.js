const express = require('express');
const router = express.Router();
const { getCategoriesWithSubcategories, getPaginatedProductsBySlug } = require('../controllers/categoryController');
const optionalAuth = require('../middlewares/optionalAuth');

router.get('/categories', optionalAuth, getCategoriesWithSubcategories);
// Dos rutas explícitas: Express 5 / path-to-regexp no admiten :param?
router.get(
  '/categories/:categorySlug/:subcategorySlug/products',
  optionalAuth,
  getPaginatedProductsBySlug
);
router.get(
  '/categories/:categorySlug/products',
  optionalAuth,
  getPaginatedProductsBySlug
);

module.exports = router;