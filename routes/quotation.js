// backend/routes/quotationRoutes.js
const express = require('express');
const router = express.Router();
const { sendQuotation } = require('../controllers/quotationController');

router.post('/send-quotation', sendQuotation);
router.post('/send-smart-coti', sendSmartCoti);

module.exports = router;
