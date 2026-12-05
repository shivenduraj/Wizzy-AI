const ScheduledWorkflow = require('../models/ScheduledWorkflow');
const { validateCronExpression, executeScheduledJob } = require('../services/schedulerService');

/**
 * GET /api/schedules
 */
async function listSchedules(req, res, next) {
  try {
    const schedules = await ScheduledWorkflow.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();
    return res.status(200).json({ schedules });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/schedules
 */
async function createSchedule(req, res, next) {
  try {
    const { name, goal, workflowId, cronExpression, timezone = 'UTC', notifyEmail = false } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Schedule name is required.' });
    }
    if (!goal || typeof goal !== 'string' || !goal.trim()) {
      return res.status(400).json({ message: 'Workflow goal is required.' });
    }

    const cronCheck = validateCronExpression(cronExpression);
    if (!cronCheck.valid) {
      return res.status(400).json({ message: cronCheck.message });
    }

    const activeCount = await ScheduledWorkflow.countDocuments({ userId: req.user._id, enabled: true });
    if (activeCount >= 3) {
      return res.status(400).json({ message: 'Free tier supports up to 3 active scheduled workflows per user.' });
    }

    const schedule = await ScheduledWorkflow.create({
      userId: req.user._id,
      name: name.trim().slice(0, 140),
      goal: goal.trim().slice(0, 2000),
      workflowId: workflowId || undefined,
      cronExpression: cronExpression.trim(),
      timezone: String(timezone || 'UTC').slice(0, 60),
      enabled: true,
      notifyEmail: Boolean(notifyEmail),
    });

    return res.status(201).json({ schedule });
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/schedules/:id
 */
async function toggleSchedule(req, res, next) {
  try {
    const { enabled } = req.body || {};
    const schedule = await ScheduledWorkflow.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { enabled: Boolean(enabled) } },
      { new: true }
    );
    if (!schedule) return res.status(404).json({ message: 'Schedule not found.' });
    return res.status(200).json({ schedule });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/schedules/:id/run-now
 */
async function runScheduleNow(req, res, next) {
  try {
    const schedule = await ScheduledWorkflow.findOne({ _id: req.params.id, userId: req.user._id });
    if (!schedule) return res.status(404).json({ message: 'Schedule not found.' });

    const result = await executeScheduledJob(schedule);
    return res.status(200).json({ schedule, result });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/schedules/:id
 */
async function deleteSchedule(req, res, next) {
  try {
    const deleted = await ScheduledWorkflow.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ message: 'Schedule not found.' });
    return res.status(200).json({ message: 'Schedule deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSchedules,
  createSchedule,
  toggleSchedule,
  runScheduleNow,
  deleteSchedule,
};
