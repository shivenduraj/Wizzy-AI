const crypto = require('crypto');
const AIHistory = require('../models/AIHistory');

/**
 * GET /api/history
 * Returns logged-in user's AI history, newest first. Supports ?limit=N
 */
async function getHistory(req, res, next) {
  try {
    const rawLimit = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;

    const history = await AIHistory.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({ history });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/history/:id
 * Returns a specific history record owned by the logged-in user.
 */
async function getHistoryById(req, res, next) {
  try {
    const record = await AIHistory.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!record) {
      return res.status(404).json({ message: 'History record not found.' });
    }

    return res.status(200).json({ record });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/history/:id
 * Deletes a history record owned by the logged-in user.
 */
async function deleteHistory(req, res, next) {
  try {
    const deleted = await AIHistory.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({ message: 'History record not found.' });
    }

    return res.status(200).json({ message: 'History record deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/history/bulk-delete
 * Deletes multiple history records owned by the logged-in user.
 */
async function bulkDeleteHistory(req, res, next) {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'Provide an array of history IDs to delete.' });
    }

    const result = await AIHistory.deleteMany({
      _id: { $in: ids },
      userId: req.user._id,
    });

    return res.status(200).json({
      message: `Deleted ${result.deletedCount} history record(s).`,
      deletedCount: result.deletedCount,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/history
 * Clears all history records owned by the logged-in user.
 */
async function clearAllHistory(req, res, next) {
  try {
    const result = await AIHistory.deleteMany({ userId: req.user._id });
    return res.status(200).json({
      message: 'All history records cleared.',
      deletedCount: result.deletedCount,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/history/:id/favorite
 * Toggles the favorite/pinned state of a history record owned by the logged-in user.
 */
async function toggleFavorite(req, res, next) {
  try {
    const record = await AIHistory.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!record) {
      return res.status(404).json({ message: 'History record not found.' });
    }

    record.isFavorite = !record.isFavorite;
    await record.save();

    return res.status(200).json({ record });
  } catch (err) {
    return next(err);
  }
}

function toLocalDateKey(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * GET /api/history/stats
 * Returns aggregated usage analytics for the logged-in user.
 * Supports ?days=7|15|30 (1..90) or ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD.
 */
async function getHistoryStats(req, res, next) {
  try {
    const userId = req.user._id;
    const { days: daysParam, startDate: startParam, endDate: endParam } = req.query;

    let rangeStart = new Date();
    let rangeEnd = new Date();
    rangeEnd.setHours(23, 59, 59, 999);

    let rangeDays = 7;
    if (startParam && endParam) {
      const parsedStart = new Date(`${startParam}T00:00:00`);
      const parsedEnd = new Date(`${endParam}T23:59:59.999`);
      if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime()) || parsedStart > parsedEnd) {
        return res.status(400).json({ message: 'Invalid custom date range.' });
      }
      const diffDays = Math.floor((parsedEnd - parsedStart) / (1000 * 60 * 60 * 24)) + 1;
      if (diffDays > 90) {
        return res.status(400).json({ message: 'Custom date range cannot exceed 90 days.' });
      }
      rangeStart = parsedStart;
      rangeEnd = parsedEnd;
      rangeDays = diffDays;
    } else {
      const parsedDays = parseInt(daysParam, 10);
      if (Number.isFinite(parsedDays) && parsedDays >= 1 && parsedDays <= 90) {
        rangeDays = parsedDays;
      }
      rangeStart.setHours(0, 0, 0, 0);
      rangeStart.setDate(rangeStart.getDate() - (rangeDays - 1));
    }

    const [totalGenerations, featureBreakdown, rangeDocs] = await Promise.all([
      AIHistory.countDocuments({ userId }),
      AIHistory.aggregate([
        { $match: { userId } },
        { $group: { _id: '$feature', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      AIHistory.find({ userId, createdAt: { $gte: rangeStart, $lte: rangeEnd } })
        .select('createdAt')
        .lean(),
    ]);

    const dayMap = new Map();
    const dailyActivity = [];
    for (let i = 0; i < rangeDays; i += 1) {
      const d = new Date(rangeStart);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() + i);
      const key = toLocalDateKey(d);
      const label =
        rangeDays <= 7
          ? d.toLocaleDateString('en-US', { weekday: 'short' })
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const entry = { date: key, label, count: 0 };
      dayMap.set(key, entry);
      dailyActivity.push(entry);
    }

    for (const doc of rangeDocs) {
      const key = toLocalDateKey(doc.createdAt);
      if (dayMap.has(key)) {
        dayMap.get(key).count += 1;
      }
    }

    const countsMap = new Map(featureBreakdown.map((item) => [item._id, item.count]));
    const allFeatures = AIHistory.ALLOWED_FEATURES || [];
    const formattedBreakdown = allFeatures
      .map((feature) => ({
        feature,
        count: countsMap.get(feature) || 0,
      }))
      .sort((a, b) => b.count - a.count || a.feature.localeCompare(b.feature));

    const topFeature = formattedBreakdown[0]?.count > 0 ? formattedBreakdown[0].feature : 'None yet';

    return res.status(200).json({
      totalGenerations,
      rangeDays,
      rangeCount: rangeDocs.length,
      last7DaysCount: rangeDocs.length,
      topFeature,
      featureBreakdown: formattedBreakdown,
      dailyActivity,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/history/:id/share
 * Enables or disables a public read-only share link for a history record owned by the user.
 */
async function toggleShare(req, res, next) {
  try {
    const record = await AIHistory.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!record) {
      return res.status(404).json({ message: 'History record not found.' });
    }

    record.isShared = !record.isShared;
    if (record.isShared && !record.shareId) {
      record.shareId = crypto.randomBytes(12).toString('hex');
    }
    await record.save();

    return res.status(200).json({ record });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/history/shared/:shareId
 * Public read-only endpoint returning only safe fields for a shared history record.
 */
async function getSharedHistory(req, res, next) {
  try {
    const { shareId } = req.params;
    if (!shareId || typeof shareId !== 'string') {
      return res.status(404).json({ message: 'Shared record not found.' });
    }

    const record = await AIHistory.findOne({
      shareId,
      isShared: true,
    })
      .select('feature userInput aiResponse createdAt -_id')
      .lean();

    if (!record) {
      return res.status(404).json({ message: 'Shared record not found or sharing was disabled.' });
    }

    return res.status(200).json({ record });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/history/:id/tags
 * Updates tags (folders/labels) on a history record owned by the user.
 */
async function updateTags(req, res, next) {
  try {
    const { tags } = req.body || {};
    if (!Array.isArray(tags)) {
      return res.status(400).json({ message: 'Tags must be an array of strings.' });
    }

    const cleaned = [
      ...new Set(
        tags
          .filter((t) => typeof t === 'string')
          .map((t) => t.trim().slice(0, 20))
          .filter(Boolean)
      ),
    ].slice(0, 5);

    const record = await AIHistory.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { tags: cleaned } },
      { new: true }
    );

    if (!record) {
      return res.status(404).json({ message: 'History record not found.' });
    }

    return res.status(200).json({ record });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getHistory,
  getHistoryById,
  deleteHistory,
  bulkDeleteHistory,
  clearAllHistory,
  toggleFavorite,
  toggleShare,
  getSharedHistory,
  updateTags,
  getHistoryStats,
};
