/**
 * Routes for admin products
 * @author msoler18
 */

const express = require('express');
const router = express.Router();
const multer = require('multer');
const adminAuthMiddleware = require('../middlewares/authMiddleware');
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getTaxonomies,
  searchProducts,
  getFilterOptions,
  getCategoryAudit,
} = require('../controllers/adminProductController');

const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

router.use(adminAuthMiddleware);

router.get('/search', searchProducts);
router.get('/filter-options', getFilterOptions);
router.get('/taxonomies', getTaxonomies);
router.get('/category-audit', getCategoryAudit);

router.get('/', getAllProducts);
router.get('/:id', getProductById);
router.post('/', upload.array('images', 10), createProduct);
router.put('/:id', upload.array('images', 10), updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;