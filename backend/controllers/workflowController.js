const WorkflowTemplate = require('../models/WorkflowTemplate');
const AgentTask = require('../models/AgentTask');
const { runAgentTask } = require('../services/agentService');

const MAX_WORKFLOW_NODES = 8;

/**
 * Validates that nodes & edges form an acyclic DAG and returns topologically ordered nodes.
 */
function topologicalSortDag(nodes, edges) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    throw new Error('Workflow must contain at least 1 node.');
  }
  if (nodes.length > MAX_WORKFLOW_NODES) {
    throw new Error(`Workflow cannot exceed ${MAX_WORKFLOW_NODES} nodes.`);
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map(nodes.map((n) => [n.id, []]));

  for (const edge of edges || []) {
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) {
      throw new Error('Workflow edge references an unknown node.');
    }
    if (edge.from === edge.to) {
      throw new Error('Self-loop connections are not allowed.');
    }
    adj.get(edge.from).push(edge.to);
    inDegree.set(edge.to, (inDegree.get(edge.to) || 0) + 1);
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered = [];
  while (queue.length > 0) {
    const curr = queue.shift();
    ordered.push(nodeMap.get(curr));
    for (const nextId of adj.get(curr)) {
      inDegree.set(nextId, inDegree.get(nextId) - 1);
      if (inDegree.get(nextId) === 0) queue.push(nextId);
    }
  }

  if (ordered.length !== nodes.length) {
    throw new Error('Workflow contains a cycle. Remove circular connections before saving or running.');
  }

  return ordered;
}

/**
 * GET /api/workflows
 */
async function listWorkflows(req, res, next) {
  try {
    const workflows = await WorkflowTemplate.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(25)
      .lean();
    return res.status(200).json({ workflows });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/workflows
 */
async function saveWorkflow(req, res, next) {
  try {
    const { id, name, nodes = [], edges = [] } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Workflow name is required.' });
    }

    topologicalSortDag(nodes, edges);

    if (id) {
      const updated = await WorkflowTemplate.findOneAndUpdate(
        { _id: id, userId: req.user._id },
        { $set: { name: name.trim().slice(0, 140), nodes, edges } },
        { new: true }
      );
      if (!updated) return res.status(404).json({ message: 'Workflow not found.' });
      return res.status(200).json({ workflow: updated });
    }

    const workflow = await WorkflowTemplate.create({
      userId: req.user._id,
      name: name.trim().slice(0, 140),
      nodes,
      edges,
    });
    return res.status(201).json({ workflow });
  } catch (err) {
    if (err.message && (err.message.includes('cycle') || err.message.includes('node') || err.message.includes('Self-loop'))) {
      return res.status(400).json({ message: err.message });
    }
    return next(err);
  }
}

/**
 * POST /api/workflows/:id/execute
 * Compiles a validated DAG into an AgentTask and executes it.
 */
async function executeWorkflow(req, res, next) {
  try {
    const wf = await WorkflowTemplate.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!wf) return res.status(404).json({ message: 'Workflow not found.' });

    const ordered = topologicalSortDag(wf.nodes, wf.edges);
    const steps = ordered.map((n, idx) => ({
      stepId: `step-${idx + 1}`,
      title: n.title,
      tool: n.tool,
      agentRole: n.agentRole || 'General',
      handoffFrom: idx > 0 ? ordered[idx - 1].title : '',
      input: n.input || n.title,
      status: 'Pending',
      requiresApproval: false,
    }));

    const task = await AgentTask.create({
      userId: req.user._id,
      goal: `Visual Workflow: ${wf.name}`,
      collaborationMode: steps.some((s) => s.agentRole !== 'General') ? 'multi' : 'single',
      maxSteps: MAX_WORKFLOW_NODES,
      status: 'Running',
      steps,
      logs: [{ level: 'info', message: `Compiled visual workflow "${wf.name}" (${steps.length} nodes) into AgentTask.` }],
    });

    setImmediate(() => {
      runAgentTask(task._id, req.user).catch(() => {});
    });

    return res.status(201).json({ task });
  } catch (err) {
    if (err.message && err.message.includes('cycle')) {
      return res.status(400).json({ message: err.message });
    }
    return next(err);
  }
}

/**
 * DELETE /api/workflows/:id
 */
async function deleteWorkflow(req, res, next) {
  try {
    const deleted = await WorkflowTemplate.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ message: 'Workflow not found.' });
    return res.status(200).json({ message: 'Workflow deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  topologicalSortDag,
  listWorkflows,
  saveWorkflow,
  executeWorkflow,
  deleteWorkflow,
};
