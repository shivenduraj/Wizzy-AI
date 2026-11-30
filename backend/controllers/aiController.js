const AIHistory = require('../models/AIHistory');
const { generateAIResponse } = require('../services/aiService');

const MAX_INPUT_LENGTH = 5000;

/**
 * Shared handler for all AI endpoints: validates input, calls AI provider, stores history.
 */
async function handleAIFeature(req, res, next, featureName) {
  try {
    const { text, tone } = req.body || {};

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json({ message: 'Input text is required and cannot be empty.' });
    }

    const trimmedInput = text.trim();
    if (trimmedInput.length > MAX_INPUT_LENGTH) {
      return res.status(400).json({
        message: `Input text exceeds the maximum allowed length of ${MAX_INPUT_LENGTH} characters.`,
      });
    }

    const aiResponse = await generateAIResponse(featureName, trimmedInput, { tone });

    const record = await AIHistory.create({
      userId: req.user._id,
      feature: featureName,
      userInput: trimmedInput,
      aiResponse,
    });

    return res.status(200).json({
      feature: featureName,
      response: aiResponse,
      historyId: record._id,
      createdAt: record.createdAt,
    });
  } catch (err) {
    return next(err);
  }
}

const generateText = (req, res, next) => handleAIFeature(req, res, next, 'AI Text Generation');
const summarizeText = (req, res, next) => handleAIFeature(req, res, next, 'Text Summarization');
const rewriteContent = (req, res, next) => handleAIFeature(req, res, next, 'Content Rewriting');
const correctGrammar = (req, res, next) => handleAIFeature(req, res, next, 'Grammar Correction');
const askQuestion = (req, res, next) => handleAIFeature(req, res, next, 'Question Answering');
const generateCreative = (req, res, next) => handleAIFeature(req, res, next, 'Creative Content Generation');

module.exports = {
  generateText,
  summarizeText,
  rewriteContent,
  correctGrammar,
  askQuestion,
  generateCreative,
};
