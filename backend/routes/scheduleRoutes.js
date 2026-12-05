const express = require('express');
const {
  listSchedules,
  createSchedule,
  toggleSchedule,
  runScheduleNow,
  deleteSchedule,
} = require('../controllers/scheduleController');
const { protect } = require('../middleware/authMiddleware');
const { aiLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listSchedules);
router.post('/', createSchedule);
router.patch('/:id', toggleSchedule);
router.post('/:id/run-now', aiLimiter, runScheduleNow);
router.delete('/:id', deleteSchedule);

module.exports = router;
