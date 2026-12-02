const express = require('express');
const { listThreads, getThreadById, deleteThread } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listThreads);
router.get('/:id', getThreadById);
router.delete('/:id', deleteThread);

module.exports = router;
