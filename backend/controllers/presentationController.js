const Presentation = require('../models/Presentation');
const { generateAIResponse } = require('../services/aiService');

function parsePresentationJson(rawText, fallbackTopic) {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        return {
          title: String(parsed.title || fallbackTopic).slice(0, 180),
          slides: parsed.slides.slice(0, 12).map((s, idx) => ({
            title: String(s.title || `Slide ${idx + 1}`).slice(0, 160),
            bullets: Array.isArray(s.bullets)
              ? s.bullets.slice(0, 6).map((b) => String(b).slice(0, 240))
              : [],
            speakerNotes: String(s.speakerNotes || '').slice(0, 1500),
          })),
        };
      }
    } catch {
      // Fallback below
    }
  }
  return {
    title: String(fallbackTopic || 'Presentation').slice(0, 180),
    slides: [
      {
        title: String(fallbackTopic || 'Overview').slice(0, 160),
        bullets: ['Key objective and context', 'Core insights and takeaways', 'Recommended next steps'],
        speakerNotes: 'Introduce the topic and walk through the main objectives.',
      },
    ],
  };
}

/**
 * POST /api/presentations/generate
 */
async function generatePresentation(req, res, next) {
  try {
    const { topic, slideCount = 6, theme = 'clean-blue', documentContext = '' } = req.body || {};
    if (!topic || typeof topic !== 'string' || !topic.trim()) {
      return res.status(400).json({ message: 'Presentation topic is required.' });
    }
    const count = Math.min(12, Math.max(3, Number(slideCount) || 6));
    const docSnippet =
      typeof documentContext === 'string' && documentContext.trim()
        ? `\n\nReference Document:\n${documentContext.trim().slice(0, 5000)}`
        : '';

    const prompt = `Create a structured ${count}-slide presentation on: "${topic.trim().slice(0, 1500)}".${docSnippet}

Return ONLY valid JSON in this exact format:
{
  "title": "Deck Title",
  "slides": [
    {
      "title": "Slide Title",
      "bullets": ["Point 1", "Point 2", "Point 3"],
      "speakerNotes": "Concise presenter notes for this slide."
    }
  ]
}`;

    const raw = await generateAIResponse('AI Text Generation', prompt, {
      length: 'detailed',
      customInstructions: req.user?.customInstructions,
    });
    const parsed = parsePresentationJson(raw, topic.trim());

    const presentation = await Presentation.create({
      userId: req.user._id,
      title: parsed.title,
      topic: topic.trim().slice(0, 1500),
      theme: ['clean-blue', 'slate-dark', 'emerald-minimal'].includes(theme) ? theme : 'clean-blue',
      slides: parsed.slides,
    });

    return res.status(201).json({ presentation });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/presentations
 */
async function listPresentations(req, res, next) {
  try {
    const presentations = await Presentation.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean();
    return res.status(200).json({ presentations });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/presentations/:id
 */
async function updatePresentation(req, res, next) {
  try {
    const { title, theme, slides } = req.body || {};
    const updates = {};
    if (typeof title === 'string' && title.trim()) updates.title = title.trim().slice(0, 180);
    if (['clean-blue', 'slate-dark', 'emerald-minimal'].includes(theme)) updates.theme = theme;
    if (Array.isArray(slides) && slides.length > 0) {
      updates.slides = slides.slice(0, 15).map((s, idx) => ({
        title: String(s.title || `Slide ${idx + 1}`).slice(0, 160),
        bullets: Array.isArray(s.bullets) ? s.bullets.slice(0, 8).map((b) => String(b).slice(0, 240)) : [],
        speakerNotes: String(s.speakerNotes || '').slice(0, 1500),
      }));
    }

    const presentation = await Presentation.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true }
    );
    if (!presentation) {
      return res.status(404).json({ message: 'Presentation not found.' });
    }
    return res.status(200).json({ presentation });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/presentations/:id
 */
async function deletePresentation(req, res, next) {
  try {
    const deleted = await Presentation.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Presentation not found.' });
    }
    return res.status(200).json({ message: 'Presentation deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  generatePresentation,
  listPresentations,
  updatePresentation,
  deletePresentation,
};
