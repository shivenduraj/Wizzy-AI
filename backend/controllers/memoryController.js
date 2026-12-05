const UserMemory = require('../models/UserMemory');
const AIHistory = require('../models/AIHistory');

const SENSITIVE_PATTERNS = [
  /\b(password|passcode|secret|api[_\s-]?key|bearer\s+[a-z0-9\-_.]+)\b/i,
  /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{20,})\b/,
  /\b\d{3}-\d{2}-\d{4}\b/, // SSN pattern
  /\b(?:\d[ -]*?){13,16}\b/, // Payment card pattern
];

function containsSensitiveInfo(text) {
  return SENSITIVE_PATTERNS.some((re) => re.test(String(text || '')));
}

async function buildRecommendations(userId) {
  const recent = await AIHistory.find({ userId })
    .select('feature createdAt')
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  const counts = {};
  for (const r of recent) {
    counts[r.feature] = (counts[r.feature] || 0) + 1;
  }

  const recs = [];
  if (!counts['Code Assistant']) {
    recs.push({
      title: 'Try Coding Studio Upgrades',
      description: 'Generate unit tests, review code, or preview HTML/CSS/JS in a sandbox.',
      href: 'workspace.html?feature=code',
    });
  }
  if (!counts['AI Chat']) {
    recs.push({
      title: 'Chat with Your Documents',
      description: 'Upload PDF, DOCX, or TXT files in AI Chat for page-cited answers.',
      href: 'chat.html',
    });
  }
  recs.push({
    title: 'Analyze CSV & Excel Spreadsheets',
    description: 'Inspect missing values, summary stats, and charts in Data Studio.',
    href: 'data-studio.html',
  });
  recs.push({
    title: 'Automate Multi-Step Goals',
    description: 'Use AI Agents with Research Citations to plan and execute workflows.',
    href: 'agent.html',
  });
  return recs.slice(0, 3);
}

/**
 * GET /api/memory
 */
async function listMemories(req, res, next) {
  try {
    const [memories, recommendations] = await Promise.all([
      UserMemory.find({ userId: req.user._id }).sort({ updatedAt: -1 }).limit(40).lean(),
      buildRecommendations(req.user._id),
    ]);
    return res.status(200).json({ memories, recommendations });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/memory
 */
async function createMemory(req, res, next) {
  try {
    const { fact, category = 'preference', enabled = true } = req.body || {};
    if (!fact || typeof fact !== 'string' || !fact.trim()) {
      return res.status(400).json({ message: 'Memory text is required.' });
    }
    if (fact.trim().length > 300) {
      return res.status(400).json({ message: 'Memory text cannot exceed 300 characters.' });
    }
    if (containsSensitiveInfo(fact)) {
      return res.status(400).json({
        message: 'Sensitive credentials, API keys, or financial/ID numbers cannot be saved to AI Memory.',
      });
    }

    const count = await UserMemory.countDocuments({ userId: req.user._id });
    if (count >= 40) {
      return res.status(400).json({ message: 'Maximum of 40 saved memories reached. Delete old memories first.' });
    }

    const memory = await UserMemory.create({
      userId: req.user._id,
      fact: fact.trim(),
      category: ['preference', 'workflow', 'style', 'background'].includes(category) ? category : 'preference',
      enabled: Boolean(enabled),
    });

    return res.status(201).json({ memory });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/memory/:id
 */
async function updateMemory(req, res, next) {
  try {
    const { fact, category, enabled } = req.body || {};
    const updates = {};

    if (fact !== undefined) {
      if (typeof fact !== 'string' || !fact.trim() || fact.trim().length > 300) {
        return res.status(400).json({ message: 'Memory text must be 1 to 300 characters.' });
      }
      if (containsSensitiveInfo(fact)) {
        return res.status(400).json({
          message: 'Sensitive credentials, API keys, or financial/ID numbers cannot be saved to AI Memory.',
        });
      }
      updates.fact = fact.trim();
    }
    if (category !== undefined && ['preference', 'workflow', 'style', 'background'].includes(category)) {
      updates.category = category;
    }
    if (enabled !== undefined) {
      updates.enabled = Boolean(enabled);
    }

    const memory = await UserMemory.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true }
    );
    if (!memory) {
      return res.status(404).json({ message: 'Memory not found.' });
    }
    return res.status(200).json({ memory });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/memory/:id
 */
async function deleteMemory(req, res, next) {
  try {
    const deleted = await UserMemory.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Memory not found.' });
    }
    return res.status(200).json({ message: 'Memory deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMemories,
  createMemory,
  updateMemory,
  deleteMemory,
  containsSensitiveInfo,
};
