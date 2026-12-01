const express = require('express');
const { getPresets, createPreset, deletePreset } = require('../controllers/presetController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getPresets);
router.post('/', createPreset);
router.delete('/:id', deletePreset);

module.exports = router;
