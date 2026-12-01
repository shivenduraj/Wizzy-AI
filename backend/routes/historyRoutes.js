const express = require('express');
const {
  getHistory,
  getHistoryById,
  deleteHistory,
  bulkDeleteHistory,
  clearAllHistory,
  toggleFavorite,
  getHistoryStats,
} = require('../controllers/historyController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getHistory);
router.delete('/', clearAllHistory);
router.post('/bulk-delete', bulkDeleteHistory);
router.get('/stats', getHistoryStats);
router.get('/:id', getHistoryById);
router.patch('/:id/favorite', toggleFavorite);
router.delete('/:id', deleteHistory);

module.exports = router;
