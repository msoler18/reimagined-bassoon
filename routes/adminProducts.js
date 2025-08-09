// backend/routes/adminProducts.js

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
} = require('../controllers/adminProductController');

// Configuración de Multer para guardar imágenes en memoria
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Proteger todas las rutas de este archivo con el middleware de admin
router.use(adminAuthMiddleware);

// Rutas del CRUD
router.get('/', getAllProducts);
router.get('/taxonomies', getTaxonomies); // Ruta para obtener categorías/subcategorías
router.get('/:id', getProductById);
router.post('/', upload.array('images', 10), createProduct); // 'images' es el nombre del campo, 10 es el máximo
router.put('/:id', upload.array('images', 10), updateProduct);
router.delete('/:id', deleteProduct);

module.exports = router;