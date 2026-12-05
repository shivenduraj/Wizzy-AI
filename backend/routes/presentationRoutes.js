const express = require('express');
const {
  generatePresentation,
  listPresentations,
  updatePresentation,
  deletePresentation,
} = require('../controllers/presentationController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listPresentations);
router.post('/generate', aiLimiter, dailyQuotaGuard, generatePresentation);
router.put('/:id', updatePresentation);
router.delete('/:id', deletePresentation);

module.exports = router;
