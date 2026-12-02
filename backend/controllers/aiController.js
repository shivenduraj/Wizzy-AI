const AIHistory = require('../models/AIHistory');
const ChatThread = require('../models/ChatThread');
const { getDailyQuotaStatus } = require('../middleware/rateLimitMiddleware');
const {
  generateAIResponse,
  streamAIResponse,
  streamChatResponse,
  analyzeImageWithAI,
  enhancePromptWithAI,
} = require('../services/aiService');

const MAX_INPUT_LENGTH = 5000;

const FEATURE_MAP = {
  generate: 'AI Text Generation',
  summarize: 'Text Summarization',
  rewrite: 'Content Rewriting',
  grammar: 'Grammar Correction',
  ask: 'Question Answering',
  creative: 'Creative Content Generation',
  code: 'Code Assistant',
  'AI Text Generation': 'AI Text Generation',
  'Text Summarization': 'Text Summarization',
  'Content Rewriting': 'Content Rewriting',
  'Grammar Correction': 'Grammar Correction',
  'Question Answering': 'Question Answering',
  'Creative Content Generation': 'Creative Content Generation',
  'Code Assistant': 'Code Assistant',
};

/**
 * Shared handler for all AI endpoints: validates input, calls AI provider, stores history.
 */
async function handleAIFeature(req, res, next, featureName) {
  try {
    const { text, tone, language, length, codeLanguage } = req.body || {};

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json({ message: 'Input text is required and cannot be empty.' });
    }

    const trimmedInput = text.trim();
    if (trimmedInput.length > MAX_INPUT_LENGTH) {
      return res.status(400).json({
        message: `Input text exceeds the maximum allowed length of ${MAX_INPUT_LENGTH} characters.`,
      });
    }

    const aiResponse = await generateAIResponse(featureName, trimmedInput, {
      tone,
      language,
      length,
      codeLanguage,
      customInstructions: req.user.customInstructions,
    });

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

/**
 * POST /api/ai/stream
 * Streams AI response chunks via Server-Sent Events (SSE) and persists history on completion.
 */
async function streamAIFeature(req, res) {
  const { feature, text, tone, language, length, codeLanguage } = req.body || {};
  const resolvedFeature = FEATURE_MAP[feature] || 'AI Text Generation';

  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ message: 'Input text is required and cannot be empty.' });
  }

  const trimmedInput = text.trim();
  if (trimmedInput.length > MAX_INPUT_LENGTH) {
    return res.status(400).json({
      message: `Input text exceeds the maximum allowed length of ${MAX_INPUT_LENGTH} characters.`,
    });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  try {
    const fullResponse = await streamAIResponse(
      resolvedFeature,
      trimmedInput,
      { tone, language, length, codeLanguage, customInstructions: req.user.customInstructions },
      (chunk) => {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    });

    const record = await AIHistory.create({
      userId: req.user._id,
      feature: resolvedFeature,
      userInput: trimmedInput,
      aiResponse: fullResponse,
    });

    res.write(
      `data: ${JSON.stringify({
        done: true,
        feature: resolvedFeature,
        historyId: record._id,
        createdAt: record.createdAt,
      })}\n\n`
    );
    return res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message || 'AI streaming failed.' })}\n\n`);
    return res.end();
  }
}

/**
 * POST /api/ai/chat/stream
 * Streams a multi-turn conversation response via SSE and saves the latest turn to AIHistory.
 */
async function streamChat(req, res) {
  const { messages, threadId } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ message: 'Messages array is required and cannot be empty.' });
  }

  if (messages.length > 20) {
    return res.status(400).json({ message: 'Conversation history cannot exceed 20 messages.' });
  }

  const sanitized = [];
  for (const msg of messages) {
    if (!msg || typeof msg.text !== 'string' || !msg.text.trim()) {
      return res.status(400).json({ message: 'Each message must include non-empty text.' });
    }
    const trimmed = msg.text.trim();
    if (trimmed.length > MAX_INPUT_LENGTH) {
      return res.status(400).json({
        message: `Message exceeds the maximum allowed length of ${MAX_INPUT_LENGTH} characters.`,
      });
    }
    sanitized.push({
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      text: trimmed,
    });
  }

  const lastUserMsg = [...sanitized].reverse().find((m) => m.role === 'user');
  if (!lastUserMsg) {
    return res.status(400).json({ message: 'At least one user message is required.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  try {
    const fullResponse = await streamChatResponse(sanitized, (chunk) => {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    });

    const record = await AIHistory.create({
      userId: req.user._id,
      feature: 'AI Chat',
      userInput: lastUserMsg.text,
      aiResponse: fullResponse,
    });

    // Persist or update saved ChatThread
    const updatedMessages = [...sanitized, { role: 'assistant', text: fullResponse }];
    let thread = null;
    if (threadId) {
      thread = await ChatThread.findOneAndUpdate(
        { _id: threadId, userId: req.user._id },
        { $set: { messages: updatedMessages } },
        { new: true }
      );
    }
    if (!thread) {
      const firstUser = sanitized.find((m) => m.role === 'user');
      const autoTitle = (firstUser?.text || 'New Chat').replace(/\s+/g, ' ').trim().slice(0, 50);
      thread = await ChatThread.create({
        userId: req.user._id,
        title: autoTitle || 'New Chat',
        messages: updatedMessages,
      });
    }

    res.write(
      `data: ${JSON.stringify({
        done: true,
        feature: 'AI Chat',
        historyId: record._id,
        threadId: thread._id,
        threadTitle: thread.title,
        createdAt: record.createdAt,
      })}\n\n`
    );
    return res.end();
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message || 'AI chat streaming failed.' })}\n\n`);
    return res.end();
  }
}

const ALLOWED_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/**
 * POST /api/ai/image-analyze
 * Analyzes an uploaded base64 image with an optional user prompt using multimodal Gemini AI.
 */
async function analyzeImage(req, res, next) {
  try {
    const { imageBase64, mimeType, prompt } = req.body || {};

    if (!imageBase64 || typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      return res.status(400).json({ message: 'Image data is required.' });
    }
    if (!mimeType || !ALLOWED_IMAGE_MIMES.includes(mimeType)) {
      return res.status(400).json({ message: 'Unsupported image type. Use PNG, JPEG, WEBP, or GIF.' });
    }

    const cleanPrompt =
      typeof prompt === 'string' && prompt.trim()
        ? prompt.trim().slice(0, MAX_INPUT_LENGTH)
        : 'Describe this image in detail and extract any visible text.';

    const aiResponse = await analyzeImageWithAI(imageBase64.trim(), mimeType, cleanPrompt);

    const record = await AIHistory.create({
      userId: req.user._id,
      feature: 'Image Analysis',
      userInput: `[Image] ${cleanPrompt}`.slice(0, MAX_INPUT_LENGTH),
      aiResponse,
    });

    return res.status(200).json({
      feature: 'Image Analysis',
      response: aiResponse,
      historyId: record._id,
      createdAt: record.createdAt,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/ai/enhance-prompt
 * Improves a brief/vague prompt into a detailed prompt without saving to AIHistory.
 */
async function enhancePrompt(req, res, next) {
  try {
    const { text } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ message: 'Please enter a prompt to enhance.' });
    }
    const trimmed = text.trim();
    if (trimmed.length > 2000) {
      return res.status(400).json({ message: 'Prompt to enhance cannot exceed 2000 characters.' });
    }

    const enhancedPrompt = await enhancePromptWithAI(trimmed);
    return res.status(200).json({ enhancedPrompt: enhancedPrompt.slice(0, MAX_INPUT_LENGTH) });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/ai/quota
 * Returns the authenticated user's daily AI generation quota status.
 */
async function getQuotaStatus(req, res, next) {
  try {
    const quota = await getDailyQuotaStatus(req.user);
    return res.status(200).json(quota);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  generateText,
  summarizeText,
  rewriteContent,
  correctGrammar,
  askQuestion,
  generateCreative,
  streamAIFeature,
  streamChat,
  analyzeImage,
  enhancePrompt,
  getQuotaStatus,
};
