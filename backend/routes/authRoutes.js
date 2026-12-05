const express = require('express');
const {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  logoutUser,
  getOAuthProviders,
  googleAuthStart,
  googleAuthCallback,
  githubAuthStart,
  githubAuthCallback,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.get('/oauth/providers', getOAuthProviders);
router.get('/google', googleAuthStart);
router.get('/google/callback', googleAuthCallback);
router.get('/github', githubAuthStart);
router.get('/github/callback', githubAuthCallback);
router.post('/logout', protect, logoutUser);
router.get('/me', protect, getMe);

module.exports = router;
