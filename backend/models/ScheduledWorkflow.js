const mongoose = require('mongoose');

const runLogSchema = new mongoose.Schema(
  {
    ranAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['Completed', 'Failed', 'Skipped'], default: 'Completed' },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'AgentTask' },
    summary: { type: String, default: '', maxlength: 300 },
  },
  { _id: false }
);

const scheduledWorkflowSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    goal: { type: String, required: true, trim: true, maxlength: 2000 },
    workflowId: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkflowTemplate' },
    cronExpression: { type: String, required: true, trim: true, maxlength: 60 },
    timezone: { type: String, default: 'UTC', trim: true, maxlength: 60 },
    enabled: { type: Boolean, default: true },
    notifyEmail: { type: Boolean, default: false },
    lastRunAt: { type: Date },
    lastStatus: { type: String, enum: ['Never', 'Completed', 'Failed', 'Skipped'], default: 'Never' },
    runHistory: { type: [runLogSchema], default: [] },
  },
  { timestamps: true }
);

scheduledWorkflowSchema.index({ userId: 1, enabled: 1, updatedAt: -1 });

module.exports = mongoose.model('ScheduledWorkflow', scheduledWorkflowSchema);
