const ChatThread = require('../models/ChatThread');

/**
 * GET /api/chats
 * Lists saved chat threads for the authenticated user.
 */
async function listThreads(req, res, next) {
  try {
    const threads = await ChatThread.find({ userId: req.user._id })
      .select('title isPinned updatedAt createdAt')
      .sort({ isPinned: -1, updatedAt: -1 })
      .limit(30)
      .lean();
    return res.status(200).json({ threads });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/chats/:id
 * Fetches a single chat thread with all messages.
 */
async function getThreadById(req, res, next) {
  try {
    const thread = await ChatThread.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!thread) {
      return res.status(404).json({ message: 'Chat thread not found.' });
    }
    return res.status(200).json({ thread });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/chats/:id
 * Deletes a saved chat thread owned by the user.
 */
async function deleteThread(req, res, next) {
  try {
    const deleted = await ChatThread.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Chat thread not found.' });
    }
    return res.status(200).json({ message: 'Chat thread deleted.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/chats/:id
 * Renames or pins/unpins a saved chat thread owned by the user.
 */
async function updateThread(req, res, next) {
  try {
    const { title, isPinned } = req.body || {};
    const updates = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0 || title.trim().length > 80) {
        return res.status(400).json({ message: 'Title must be between 1 and 80 characters.' });
      }
      updates.title = title.trim();
    }

    if (isPinned !== undefined) {
      if (typeof isPinned !== 'boolean') {
        return res.status(400).json({ message: 'isPinned must be a boolean.' });
      }
      updates.isPinned = isPinned;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid update fields provided.' });
    }

    const thread = await ChatThread.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select('title isPinned updatedAt createdAt')
      .lean();

    if (!thread) {
      return res.status(404).json({ message: 'Chat thread not found.' });
    }
    return res.status(200).json({ thread });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listThreads, getThreadById, updateThread, deleteThread };
