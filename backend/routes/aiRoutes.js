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
  getQuotaStatus,
  getProviders,
} = require('../controllers/aiController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect, aiLimiter);

router.get('/quota', getQuotaStatus);
router.get('/providers', getProviders);
router.post('/enhance-prompt', enhancePrompt);

router.use(dailyQuotaGuard);

router.post('/stream', streamAIFeature);
router.post('/chat/stream', streamChat);
router.post('/image-analyze', analyzeImage);
router.post('/generate', generateText);
router.post('/summarize', summarizeText);
router.post('/rewrite', rewriteContent);
router.post('/grammar', correctGrammar);
router.post('/ask', askQuestion);
router.post('/creative', generateCreative);

module.exports = router;
