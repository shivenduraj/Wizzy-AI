const EventEmitter = require('events');
const AgentTask = require('../models/AgentTask');
const { generateAIResponse } = require('./aiService');
const { TOOL_DEFINITIONS, executeTool } = require('./agentTools');

const agentEvents = new EventEmitter();
agentEvents.setMaxListeners(50);

function emitTaskUpdate(task) {
  agentEvents.emit(`task:${task._id.toString()}`, {
    id: task._id,
    status: task.status,
    steps: task.steps,
    finalOutput: task.finalOutput,
    logs: task.logs,
    updatedAt: task.updatedAt,
  });
}

const AGENT_ROLES = ['General', 'Researcher', 'Analyst', 'Writer', 'Coder', 'Reviewer'];
const MAX_AGENT_STEPS = 6;

function parsePlannedSteps(rawText, goal, hasDoc, collaborationMode = 'single') {
  try {
    const cleaned = String(rawText || '')
      .replace(/^```(?:json)?/im, '')
      .replace(/```$/m, '')
      .trim();
    const match = cleaned.match(/\[[\s\S]*\]/);
    const arr = JSON.parse(match ? match[0] : cleaned);
    const validTools = new Set(TOOL_DEFINITIONS.map((t) => t.name));

    if (Array.isArray(arr) && arr.length > 0) {
      return arr.slice(0, MAX_AGENT_STEPS).map((item, idx) => ({
        stepId: `step-${idx + 1}`,
        title: String(item.title || `Step ${idx + 1}`).slice(0, 180),
        tool: validTools.has(item.tool) ? item.tool : 'content_generate',
        input: String(item.input || goal).slice(0, 3500),
        status: 'Pending',
        requiresApproval: item.tool === 'save_to_workspace',
        agentRole: AGENT_ROLES.includes(item.agentRole)
          ? item.agentRole
          : collaborationMode === 'multi'
          ? ['Researcher', 'Analyst', 'Writer', 'Reviewer'][idx % 4]
          : 'General',
        handoffFrom: idx > 0 ? String(item.handoffFrom || '').slice(0, 60) : '',
      }));
    }
  } catch {
    // Fallback structured plan if LLM output is not valid JSON
  }

  if (collaborationMode === 'multi') {
    return [
      {
        stepId: 'step-1',
        title: hasDoc ? 'Analyze uploaded document context' : 'Research topic and gather sources',
        tool: hasDoc ? 'document_summarize' : 'web_research',
        input: goal,
        status: 'Pending',
        requiresApproval: false,
        agentRole: 'Researcher',
        handoffFrom: '',
      },
      {
        stepId: 'step-2',
        title: 'Extract key insights and structure',
        tool: 'content_generate',
        input: `Analyze the findings and outline core insights for: ${goal}`,
        status: 'Pending',
        requiresApproval: false,
        agentRole: 'Analyst',
        handoffFrom: 'Researcher',
      },
      {
        stepId: 'step-3',
        title: 'Draft comprehensive deliverable',
        tool: 'content_generate',
        input: `Write the complete, polished deliverable for: ${goal}`,
        status: 'Pending',
        requiresApproval: false,
        agentRole: 'Writer',
        handoffFrom: 'Analyst',
      },
      {
        stepId: 'step-4',
        title: 'Review accuracy, completeness & clarity',
        tool: 'content_generate',
        input: `Review and refine the draft for accuracy, edge cases, and clarity for: ${goal}`,
        status: 'Pending',
        requiresApproval: false,
        agentRole: 'Reviewer',
        handoffFrom: 'Writer',
      },
    ];
  }

  const fallback = [];
  if (hasDoc) {
    fallback.push({
      stepId: 'step-1',
      title: 'Analyze and summarize uploaded document',
      tool: 'document_summarize',
      input: goal,
      status: 'Pending',
      requiresApproval: false,
      agentRole: 'General',
    });
  } else {
    fallback.push({
      stepId: 'step-1',
      title: 'Research topic and gather key facts',
      tool: 'web_research',
      input: goal,
      status: 'Pending',
      requiresApproval: false,
      agentRole: 'General',
    });
  }
  fallback.push({
    stepId: 'step-2',
    title: 'Synthesize structured deliverable',
    tool: 'content_generate',
    input: `Create a thorough, well-structured response for: ${goal}`,
    status: 'Pending',
    requiresApproval: false,
    agentRole: 'General',
  });
  return fallback;
}

/**
 * Generates an execution plan for a user goal and saves it in Awaiting Approval state.
 */
async function createAgentPlan(user, goal, documentContext = '', options = {}) {
  const collaborationMode = options.collaborationMode === 'multi' ? 'multi' : 'single';
  const toolDesc = TOOL_DEFINITIONS.map((t) => `- ${t.name}: ${t.description}`).join('\n');
  const docNote = documentContext ? `\nUser also attached a document (${documentContext.length} chars). Include document_summarize as Step 1.` : '';
  const multiNote =
    collaborationMode === 'multi'
      ? '\nAssign each step a specialized "agentRole" from ["Researcher", "Analyst", "Writer", "Coder", "Reviewer"] and "handoffFrom" naming the prior role.'
      : '';
  const plannerPrompt = `You are Wizzy AI Agent Planner. Break down the user's goal into ${collaborationMode === 'multi' ? '3 to 5' : '2 to 4'} concrete sequential steps (max ${MAX_AGENT_STEPS}) using ONLY these tools:\n${toolDesc}${docNote}${multiNote}\n\nReturn ONLY a JSON array of objects with keys: "title" (short action), "tool" (exact tool name), "input" (specific prompt/query for that tool)${collaborationMode === 'multi' ? ', "agentRole", and "handoffFrom"' : ''}.\n\nUser Goal: ${goal}`;

  let rawPlan = '';
  try {
    rawPlan = await generateAIResponse('AI Text Generation', plannerPrompt, { length: 'medium' });
  } catch {
    rawPlan = '';
  }

  const steps = parsePlannedSteps(rawPlan, goal, Boolean(documentContext), collaborationMode);
  const task = await AgentTask.create({
    userId: user._id,
    goal: goal.trim(),
    documentContext: (documentContext || '').slice(0, 15000),
    collaborationMode,
    maxSteps: MAX_AGENT_STEPS,
    status: 'Awaiting Approval',
    steps,
    logs: [
      {
        level: 'info',
        message: `Created ${steps.length}-step ${collaborationMode === 'multi' ? 'multi-agent ' : ''}execution plan. Awaiting user approval.`,
      },
    ],
  });

  return task;
}

/**
 * Executes pending/retried steps of an approved AgentTask asynchronously.
 */
async function runAgentTask(taskId, user) {
  let task = await AgentTask.findById(taskId);
  if (!task) return;

  task.status = 'Running';
  task.logs.push({ level: 'info', message: 'Execution started.' });
  await task.save();
  emitTaskUpdate(task);

  const previousOutputs = task.steps
    .filter((s) => s.status === 'Completed' && s.output)
    .map((s) => `${s.title}:\n${s.output}`);

  for (let i = 0; i < task.steps.length; i += 1) {
    // Re-read status before each step to honor Pause or Stop
    const fresh = await AgentTask.findById(taskId).select('status');
    if (!fresh || fresh.status === 'Paused' || fresh.status === 'Stopped') {
      return;
    }

    const step = task.steps[i];
    if (step.status === 'Completed' || step.status === 'Skipped') {
      continue;
    }

    step.status = 'Running';
    step.error = '';
    step.startedAt = new Date();
    task.logs.push({ level: 'info', message: `Running ${step.stepId}: ${step.title} (${step.tool})` });
    await task.save();
    emitTaskUpdate(task);

    try {
      const output = await executeTool(step.tool, step.input, { user, task, previousOutputs });
      step.status = 'Completed';
      step.output = output;
      step.completedAt = new Date();
      previousOutputs.push(`${step.title}:\n${output}`);
      task.logs.push({ level: 'success', message: `Completed ${step.stepId}: ${step.title}` });
      await task.save();
      emitTaskUpdate(task);
    } catch (err) {
      step.status = 'Failed';
      step.error = err.message || 'Tool execution failed.';
      step.completedAt = new Date();
      task.status = 'Failed';
      task.logs.push({ level: 'error', message: `Failed ${step.stepId}: ${step.error}` });
      await task.save();
      emitTaskUpdate(task);
      return;
    }
  }

  // Synthesize final deliverable
  try {
    const synthPrompt = `Goal: ${task.goal}\n\nStep Results:\n${previousOutputs.join('\n\n---\n\n').slice(0, 4200)}\n\nSynthesize a clear, well-structured final deliverable in Markdown.`;
    task.finalOutput = await generateAIResponse('AI Text Generation', synthPrompt, {
      length: 'detailed',
      customInstructions: user?.customInstructions,
    });
  } catch {
    task.finalOutput = previousOutputs.join('\n\n---\n\n');
  }

  task.status = 'Completed';
  task.logs.push({ level: 'success', message: 'All steps completed. Final deliverable ready.' });
  await task.save();
  emitTaskUpdate(task);
}

module.exports = {
  createAgentPlan,
  runAgentTask,
  emitTaskUpdate,
  agentEvents,
};
