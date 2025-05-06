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
const optionalAuth  = require('../middlewares/optionalAuth');

router.get('/search', verifyToken, searchProducts);
router.get('/random-products', verifyToken, getRandomProducts);
router.get('/all', optionalAuth, getAllProducts);
router.get('/deals',optionalAuth, getDealProducts);
router.get('/:slug', verifyToken, getProductBySlug);
router.get('/:slug/estimate', verifyToken, estimateProduct);

module.exports = router;
