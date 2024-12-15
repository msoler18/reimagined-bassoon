// backend/routes/images.js
const express = require('express');
const { getImagesByReference } = require('../services/imageService');

const router = express.Router();

router.get('/images', async (req, res) => {
  const { reference } = req.query;
  console.log(`GET /images?reference=${reference}`);

  if (!reference) {
    return res.status(400).json({ error: 'Missing "reference" query parameter' });
  }

  try {
    const images = await getImagesByReference(reference);
    console.log(`Images to return for ${reference}:`, images);
    return res.json(images);
  } catch (error) {
    console.error('Error fetching images:', error);
    return res.status(500).json({ error: 'Error fetching images' });
  }
});

module.exports = router;
