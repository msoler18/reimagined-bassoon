const express = require('express');
const router = express.Router();
const { 
  getRandomProducts, 
  getProductBySlug, 
  searchProducts,
  getAllProducts,
  estimateProduct,
  getDealProducts
} = require('../controllers/productsController');
const verifyToken = require('../middlewares/authMiddleware');
const optionalAuth = require('../middlewares/optionalAuth');

router.get('/search', optionalAuth, searchProducts);
router.get('/random-products', optionalAuth, getRandomProducts);
router.get('/all', optionalAuth, getAllProducts);
router.get('/deals', optionalAuth, getDealProducts);
router.get('/:slug', optionalAuth, getProductBySlug);
router.get('/:slug/estimate', optionalAuth, estimateProduct);

module.exports = router;