const express = require('express');
const {
  getHistory,
  getHistoryById,
  deleteHistory,
  bulkDeleteHistory,
  clearAllHistory,
  toggleFavorite,
  toggleShare,
  getSharedHistory,
  updateTags,
  getHistoryStats,
} = require('../controllers/historyController');
const { protect } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// Public read-only route for shared items (rate-limited)
router.get('/shared/:shareId', authLimiter, getSharedHistory);

router.use(protect);

router.get('/', getHistory);
router.delete('/', clearAllHistory);
router.post('/bulk-delete', bulkDeleteHistory);
router.get('/stats', getHistoryStats);
router.get('/:id', getHistoryById);
router.patch('/:id/favorite', toggleFavorite);
router.patch('/:id/share', toggleShare);
router.patch('/:id/tags', updateTags);
router.delete('/:id', deleteHistory);

module.exports = router;
