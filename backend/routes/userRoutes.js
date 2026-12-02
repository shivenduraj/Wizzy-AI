const express = require('express');
const { getProfile, updateProfile, changePassword, deleteProfile } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.delete('/profile', deleteProfile);
router.put('/password', changePassword);

module.exports = router;
