const express = require('express');
const {
  listWorkflows,
  saveWorkflow,
  executeWorkflow,
  deleteWorkflow,
} = require('../controllers/workflowController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter, dailyQuotaGuard } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listWorkflows);
router.post('/', saveWorkflow);
router.post('/:id/execute', aiLimiter, dailyQuotaGuard, executeWorkflow);
router.delete('/:id', deleteWorkflow);

module.exports = router;
