const express = require('express');
const {
  createGeneratedImages,
  listGeneratedImages,
  deleteGeneratedImage,
} = require('../controllers/imageController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect, aiLimiter);

router.get('/', listGeneratedImages);
router.post('/generate', dailyQuotaGuard, createGeneratedImages);
router.delete('/:id', deleteGeneratedImage);

module.exports = router;
