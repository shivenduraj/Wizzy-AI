const mongoose = require('mongoose');
const User = require('../models/User');
const AIHistory = require('../models/AIHistory');
const ChatThread = require('../models/ChatThread');
const Preset = require('../models/Preset');

/**
 * GET /api/admin/health
 * Returns system health metrics, database status, platform counts, and recent activity.
 */
async function getSystemHealth(_req, res, next) {
  try {
    const mem = process.memoryUsage();
    const toMb = (bytes) => Math.round((bytes / (1024 * 1024)) * 10) / 10;

    const [
      totalUsers,
      adminUsers,
      totalHistory,
      totalChatThreads,
      totalPresets,
      topFeatures,
      recentActivity,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      AIHistory.countDocuments(),
      ChatThread.countDocuments(),
      Preset.countDocuments(),
      AIHistory.aggregate([
        { $group: { _id: '$feature', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
        { $project: { _id: 0, feature: '$_id', count: 1 } },
      ]),
      AIHistory.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select('userId feature userInput createdAt')
        .populate('userId', 'name email')
        .lean(),
    ]);

    return res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      runtime: {
        uptimeSeconds: Math.floor(process.uptime()),
        nodeVersion: process.version,
        platform: process.platform,
        memory: {
          rssMb: toMb(mem.rss),
          heapUsedMb: toMb(mem.heapUsed),
          heapTotalMb: toMb(mem.heapTotal),
        },
      },
      database: {
        status: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
        name: mongoose.connection.name || null,
      },
      aiProvider: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      },
      counts: {
        users: totalUsers,
        admins: adminUsers,
        historyRecords: totalHistory,
        chatThreads: totalChatThreads,
        customPresets: totalPresets,
      },
      topFeatures,
      recentActivity: recentActivity.map((item) => ({
        id: item._id,
        feature: item.feature,
        promptPreview: (item.userInput || '').slice(0, 80),
        userName: item.userId?.name || 'Unknown',
        userEmail: item.userId?.email || '',
        createdAt: item.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/users
 * Lists all users (excluding passwords) with generation counts and optional search.
 */
async function listUsers(req, res, next) {
  try {
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
    const search = rawSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filter = search
      ? {
          $or: [
            { name: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
          ],
        }
      : {};

    const users = await User.find(filter)
      .select('name email role createdAt lastLoginAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const userIds = users.map((u) => u._id);
    const countsAgg = await AIHistory.aggregate([
      { $match: { userId: { $in: userIds } } },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);

    const countMap = new Map(countsAgg.map((c) => [c._id.toString(), c.count]));

    return res.status(200).json({
      users: users.map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        role: u.role || 'user',
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt || null,
        generationsCount: countMap.get(u._id.toString()) || 0,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/admin/users/:id/role
 * Updates a user's role ('user' or 'admin'). Prevents self-demotion.
 */
async function updateUserRole(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role must be "user" or "admin".' });
    }

    if (id === req.user._id.toString() && role !== 'admin') {
      return res.status(400).json({ message: 'You cannot demote your own admin account.' });
    }

    const user = await User.findByIdAndUpdate(
      id,
      { role },
      { new: true, runValidators: true }
    ).select('name email role createdAt');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    return res.status(200).json({
      message: `User role updated to ${user.role}.`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSystemHealth,
  listUsers,
  updateUserRole,
};
