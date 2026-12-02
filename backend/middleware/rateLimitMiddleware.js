const rateLimit = require('express-rate-limit');
const AIHistory = require('../models/AIHistory');

const isTestEnv = process.env.NODE_ENV === 'test';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTestEnv ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTestEnv ? 1000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'AI request rate limit reached. Please wait a few minutes before trying again.',
  },
});

/**
 * Computes a user's daily AI generation quota status (UTC day window).
 */
async function getDailyQuotaStatus(user) {
  const now = new Date();
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const resetAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

  const role = user?.role || 'user';
  const rawLimit =
    role === 'admin'
      ? Number(process.env.ADMIN_DAILY_AI_QUOTA || 500)
      : Number(process.env.DAILY_AI_QUOTA || 100);
  const dailyLimit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 100;

  const usedToday = await AIHistory.countDocuments({
    userId: user._id,
    createdAt: { $gte: startOfDay },
  });

  return {
    usedToday,
    dailyLimit,
    remaining: Math.max(0, dailyLimit - usedToday),
    resetAt: resetAt.toISOString(),
    role,
  };
}

/**
 * Enforces the per-user daily AI generation quota.
 */
async function dailyQuotaGuard(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    const quota = await getDailyQuotaStatus(req.user);
    if (quota.remaining <= 0) {
      return res.status(429).json({
        message: 'Daily AI usage quota reached. Resets at UTC midnight.',
        quota,
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { authLimiter, aiLimiter, getDailyQuotaStatus, dailyQuotaGuard };
