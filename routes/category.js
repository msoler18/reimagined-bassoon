const express = require('express');
const router = express.Router();
const { getCategoriesWithSubcategories, getPaginatedProductsBySlug } = require('../controllers/categoryController');
const optionalAuth = require('../middlewares/optionalAuth');

router.get('/categories', optionalAuth, getCategoriesWithSubcategories);
router.get(
  '/categories/:categorySlug/:subcategorySlug?/products',
  optionalAuth,
  getPaginatedProductsBySlug
);

module.exports = router;