const express = require('express');
const { analyzeDataset, listAnalyses, deleteAnalysis } = require('../controllers/dataController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listAnalyses);
router.post('/analyze', aiLimiter, dailyQuotaGuard, analyzeDataset);
router.delete('/:id', deleteAnalysis);

module.exports = router;
