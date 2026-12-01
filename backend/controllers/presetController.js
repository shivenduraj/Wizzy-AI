const Preset = require('../models/Preset');

/**
 * GET /api/presets
 * Returns custom prompt presets for the logged-in user.
 */
async function getPresets(req, res, next) {
  try {
    const presets = await Preset.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ presets });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/presets
 * Creates a new custom prompt preset for the logged-in user.
 */
async function createPreset(req, res, next) {
  try {
    const { feature, label, promptText } = req.body || {};

    if (!label || typeof label !== 'string' || !label.trim()) {
      return res.status(400).json({ message: 'Preset label is required.' });
    }
    if (!promptText || typeof promptText !== 'string' || !promptText.trim()) {
      return res.status(400).json({ message: 'Prompt text is required.' });
    }

    const preset = await Preset.create({
      userId: req.user._id,
      feature: feature || 'generate',
      label: label.trim().slice(0, 40),
      promptText: promptText.trim().slice(0, 5000),
    });

    return res.status(201).json({ preset });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/presets/:id
 * Deletes a custom preset owned by the logged-in user.
 */
async function deletePreset(req, res, next) {
  try {
    const deleted = await Preset.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({ message: 'Preset not found.' });
    }

    return res.status(200).json({ message: 'Preset deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getPresets, createPreset, deletePreset };
