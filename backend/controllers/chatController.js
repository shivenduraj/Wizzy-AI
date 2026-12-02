const ChatThread = require('../models/ChatThread');

/**
 * GET /api/chats
 * Lists saved chat threads for the authenticated user.
 */
async function listThreads(req, res, next) {
  try {
    const threads = await ChatThread.find({ userId: req.user._id })
      .select('title updatedAt createdAt')
      .sort({ updatedAt: -1 })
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

module.exports = { listThreads, getThreadById, deleteThread };
