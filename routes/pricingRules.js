const express = require('express');
const router = express.Router();
const adminAuthMiddleware = require('../middlewares/authMiddleware');
const { getRules, upsertRule } = require('../controllers/pricingRuleController');

// Proteger todas las rutas de este archivo
router.use(adminAuthMiddleware);

router.get('/', getRules);
router.post('/', upsertRule); // Endpoint único para crear y actualizar

module.exports = router;