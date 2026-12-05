const express = require('express');
const {
  planGoal,
  listAgentTasks,
  getAgentTask,
  approveAgentTask,
  pauseAgentTask,
  resumeAgentTask,
  stopAgentTask,
  retryAgentTask,
  deleteAgentTask,
  streamAgentTask,
} = require('../controllers/agentController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// SSE stream handles its own header/query JWT verification for EventSource compatibility
router.get('/:id/stream', streamAgentTask);

router.use(protect);

router.get('/', listAgentTasks);
router.post('/plan', aiLimiter, dailyQuotaGuard, planGoal);
router.get('/:id', getAgentTask);
router.post('/:id/approve', aiLimiter, approveAgentTask);
router.post('/:id/pause', pauseAgentTask);
router.post('/:id/resume', resumeAgentTask);
router.post('/:id/stop', stopAgentTask);
router.post('/:id/retry', aiLimiter, retryAgentTask);
router.delete('/:id', deleteAgentTask);

module.exports = router;
