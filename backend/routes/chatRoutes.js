const express = require('express');
const { listThreads, getThreadById, updateThread, deleteThread } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listThreads);
router.get('/:id', getThreadById);
router.patch('/:id', updateThread);
router.delete('/:id', deleteThread);

module.exports = router;
