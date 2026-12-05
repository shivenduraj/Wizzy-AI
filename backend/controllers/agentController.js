const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AgentTask = require('../models/AgentTask');
const { createAgentPlan, runAgentTask, emitTaskUpdate, agentEvents } = require('../services/agentService');

/**
 * POST /api/agents/plan
 */
async function planGoal(req, res, next) {
  try {
    const { goal, documentContext = '', collaborationMode = 'single' } = req.body || {};
    if (!goal || typeof goal !== 'string' || goal.trim().length === 0) {
      return res.status(400).json({ message: 'Agent goal is required.' });
    }
    if (goal.trim().length > 3000) {
      return res.status(400).json({ message: 'Agent goal cannot exceed 3000 characters.' });
    }

    const task = await createAgentPlan(
      req.user,
      goal.trim(),
      typeof documentContext === 'string' ? documentContext : '',
      { collaborationMode }
    );
    return res.status(201).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/agents
 */
async function listAgentTasks(req, res, next) {
  try {
    const tasks = await AgentTask.find({ userId: req.user._id })
      .select('goal status steps.status createdAt updatedAt')
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean();
    return res.status(200).json({ tasks });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/agents/:id
 */
async function getAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/agents/:id/approve
 */
async function approveAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    if (task.status === 'Running') {
      return res.status(200).json({ task });
    }

    task.status = 'Running';
    await task.save();
    emitTaskUpdate(task);

    // Run asynchronously in background
    setImmediate(() => {
      runAgentTask(task._id, req.user).catch((err) => {
        console.error('Agent run error:', err.message);
      });
    });

    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/agents/:id/pause
 */
async function pauseAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    task.status = 'Paused';
    task.logs.push({ level: 'warning', message: 'Execution paused by user.' });
    await task.save();
    emitTaskUpdate(task);
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/agents/:id/resume
 */
async function resumeAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    setImmediate(() => {
      runAgentTask(task._id, req.user).catch((err) => console.error('Agent resume error:', err.message));
    });
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/agents/:id/stop
 */
async function stopAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    task.status = 'Stopped';
    task.logs.push({ level: 'warning', message: 'Execution stopped by user.' });
    await task.save();
    emitTaskUpdate(task);
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/agents/:id/retry
 */
async function retryAgentTask(req, res, next) {
  try {
    const task = await AgentTask.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });
    task.steps.forEach((s) => {
      if (s.status === 'Failed') {
        s.status = 'Pending';
        s.error = '';
      }
    });
    task.status = 'Running';
    task.logs.push({ level: 'info', message: 'Retrying failed steps...' });
    await task.save();
    emitTaskUpdate(task);

    setImmediate(() => {
      runAgentTask(task._id, req.user).catch((err) => console.error('Agent retry error:', err.message));
    });
    return res.status(200).json({ task });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/agents/:id
 */
async function deleteAgentTask(req, res, next) {
  try {
    const deleted = await AgentTask.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ message: 'Agent task not found.' });
    return res.status(200).json({ message: 'Agent task deleted.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/agents/:id/stream
 * Server-Sent Events stream for live AgentTask progress updates.
 */
async function streamAgentTask(req, res) {
  try {
    const token =
      (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
        ? req.headers.authorization.split(' ')[1]
        : null) || req.query.token;

    if (!token) return res.status(401).json({ message: 'Authentication required.' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('_id tokenVersion');
    if (!user || (typeof decoded.tv === 'number' && decoded.tv !== (user.tokenVersion || 0))) {
      return res.status(401).json({ message: 'Invalid session.' });
    }

    const task = await AgentTask.findOne({ _id: req.params.id, userId: user._id }).lean();
    if (!task) return res.status(404).json({ message: 'Agent task not found.' });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    res.write(`data: ${JSON.stringify(task)}\n\n`);

    const eventName = `task:${task._id.toString()}`;
    const listener = (payload) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };
    agentEvents.on(eventName, listener);

    req.on('close', () => {
      agentEvents.off(eventName, listener);
    });
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

module.exports = {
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
};
