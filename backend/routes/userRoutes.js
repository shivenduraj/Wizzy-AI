const express = require('express');
const {
  getProfile,
  updateProfile,
  changePassword,
  deleteProfile,
  getSessions,
  logoutAllSessions,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.delete('/profile', deleteProfile);
router.put('/password', changePassword);
router.get('/sessions', getSessions);
router.post('/logout-all', logoutAllSessions);

module.exports = router;
