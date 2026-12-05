const GeneratedImage = require('../models/GeneratedImage');
const { generateImages, SIZE_MAP, STYLE_MODIFIERS } = require('../services/imageService');

/**
 * POST /api/images/generate
 * Generates 1-4 AI images, stores them in MongoDB, and returns them.
 */
async function createGeneratedImages(req, res, next) {
  try {
    const { prompt, style = 'realistic', aspectRatio = '1:1', quality = 'standard', count = 1 } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length === 0) {
      return res.status(400).json({ message: 'Image prompt is required.' });
    }
    if (prompt.trim().length > 2000) {
      return res.status(400).json({ message: 'Image prompt cannot exceed 2000 characters.' });
    }
    if (!Object.prototype.hasOwnProperty.call(STYLE_MODIFIERS, style)) {
      return res.status(400).json({ message: 'Invalid image style selected.' });
    }
    if (!Object.prototype.hasOwnProperty.call(SIZE_MAP, aspectRatio)) {
      return res.status(400).json({ message: 'Invalid aspect ratio selected.' });
    }
    if (!['standard', 'hd'].includes(quality)) {
      return res.status(400).json({ message: 'Quality must be "standard" or "hd".' });
    }

    const safeCount = Math.min(4, Math.max(1, Number(count) || 1));
    const { styledPrompt, results } = await generateImages({
      prompt: prompt.trim(),
      style,
      aspectRatio,
      quality,
      count: safeCount,
    });

    const saved = await GeneratedImage.insertMany(
      results.map((r) => ({
        userId: req.user._id,
        prompt: prompt.trim(),
        styledPrompt,
        style,
        aspectRatio,
        quality,
        provider: r.provider,
        seed: r.seed,
        imageDataUrl: r.imageDataUrl,
      }))
    );

    return res.status(201).json({
      message: `Generated ${saved.length} image${saved.length > 1 ? 's' : ''}.`,
      images: saved,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/images
 * Lists the authenticated user's generated images.
 */
async function listGeneratedImages(req, res, next) {
  try {
    const images = await GeneratedImage.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.status(200).json({ images });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/images/:id
 * Deletes a generated image owned by the authenticated user.
 */
async function deleteGeneratedImage(req, res, next) {
  try {
    const deleted = await GeneratedImage.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Generated image not found.' });
    }
    return res.status(200).json({ message: 'Generated image deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createGeneratedImages,
  listGeneratedImages,
  deleteGeneratedImage,
};
