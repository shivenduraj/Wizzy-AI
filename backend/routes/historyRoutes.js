const express = require('express');
const { getHistory, getHistoryById, deleteHistory, toggleFavorite, getHistoryStats } = require('../controllers/historyController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getHistory);
router.get('/stats', getHistoryStats);
router.get('/:id', getHistoryById);
router.patch('/:id/favorite', toggleFavorite);
router.delete('/:id', deleteHistory);

module.exports = router;
