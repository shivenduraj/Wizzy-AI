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

module.exports = { getHistory, getHistoryById, deleteHistory };
