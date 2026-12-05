const mongoose = require('mongoose');

const agentStepSchema = new mongoose.Schema(
  {
    stepId: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    tool: {
      type: String,
      enum: [
        'web_research',
        'document_summarize',
        'content_generate',
        'image_generate',
        'calculate',
        'save_to_workspace',
      ],
      default: 'content_generate',
    },
    input: { type: String, default: '', maxlength: 4000 },
    status: {
      type: String,
      enum: ['Pending', 'Running', 'Completed', 'Failed', 'Skipped'],
      default: 'Pending',
    },
    requiresApproval: { type: Boolean, default: false },
    agentRole: {
      type: String,
      enum: ['General', 'Researcher', 'Analyst', 'Writer', 'Coder', 'Reviewer'],
      default: 'General',
    },
    handoffFrom: { type: String, default: '', maxlength: 60 },
    output: { type: String, default: '' },
    error: { type: String, default: '' },
    startedAt: { type: Date },
    completedAt: { type: Date },
  },
  { _id: false }
);

const agentLogSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now },
    level: { type: String, enum: ['info', 'success', 'warning', 'error'], default: 'info' },
    message: { type: String, required: true },
  },
  { _id: false }
);

const agentTaskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    goal: {
      type: String,
      required: [true, 'Agent goal is required'],
      trim: true,
      maxlength: 3000,
    },
    documentContext: {
      type: String,
      default: '',
      maxlength: 15000,
    },
    collaborationMode: {
      type: String,
      enum: ['single', 'multi'],
      default: 'single',
    },
    maxSteps: {
      type: Number,
      default: 6,
      max: 8,
    },
    status: {
      type: String,
      enum: ['Awaiting Approval', 'Running', 'Paused', 'Completed', 'Failed', 'Stopped'],
      default: 'Awaiting Approval',
    },
    steps: {
      type: [agentStepSchema],
      default: [],
    },
    finalOutput: {
      type: String,
      default: '',
    },
    logs: {
      type: [agentLogSchema],
      default: [],
    },
  },
  { timestamps: true }
);

agentTaskSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('AgentTask', agentTaskSchema);
