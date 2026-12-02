const express = require('express');
const {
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
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect, aiLimiter);

router.post('/stream', streamAIFeature);
router.post('/chat/stream', streamChat);
router.post('/image-analyze', analyzeImage);
router.post('/enhance-prompt', enhancePrompt);
router.post('/generate', generateText);
router.post('/summarize', summarizeText);
router.post('/rewrite', rewriteContent);
router.post('/grammar', correctGrammar);
router.post('/ask', askQuestion);
router.post('/creative', generateCreative);

module.exports = router;
