const express = require('express');
const router = express.Router();
const { getCategoriesWithSubcategories, getPaginatedProductsBySlug } = require('../controllers/categoryController');
const verifyToken = require('../middlewares/authMiddleware');

router.get('/categories', verifyToken, getCategoriesWithSubcategories);
router.get(
  '/categories/:categorySlug/:subcategorySlug?/products',
  verifyToken,
  getPaginatedProductsBySlug
);

module.exports = router;
