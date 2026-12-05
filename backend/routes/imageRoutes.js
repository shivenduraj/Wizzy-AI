const express = require('express');
const {
  createGeneratedImages,
  listGeneratedImages,
  deleteGeneratedImage,
} = require('../controllers/imageController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listGeneratedImages);
router.post('/generate', aiLimiter, dailyQuotaGuard, createGeneratedImages);
router.delete('/:id', deleteGeneratedImage);

module.exports = router;
