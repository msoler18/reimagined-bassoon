const express = require('express');
const router = express.Router();
const { 
  getRandomProducts, 
  getProductBySlug, 
  searchProducts
} = require('../controllers/productsController');
const verifyToken = require('../middlewares/authMiddleware');

router.get('/search', verifyToken, searchProducts);
router.get('/random-products', verifyToken, getRandomProducts);
router.get('/:slug', verifyToken, getProductBySlug);

module.exports = router;
