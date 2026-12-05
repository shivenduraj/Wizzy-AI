const mongoose = require('mongoose');

const workflowNodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 40 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    tool: {
      type: String,
      enum: ['web_research', 'document_summarize', 'content_generate', 'image_generate', 'calculate', 'save_to_workspace'],
      default: 'content_generate',
    },
    agentRole: {
      type: String,
      enum: ['General', 'Researcher', 'Analyst', 'Writer', 'Coder', 'Reviewer'],
      default: 'General',
    },
    input: { type: String, default: '', maxlength: 3000 },
    x: { type: Number, default: 60 },
    y: { type: Number, default: 60 },
  },
  { _id: false }
);

const workflowEdgeSchema = new mongoose.Schema(
  {
    from: { type: String, required: true },
    to: { type: String, required: true },
  },
  { _id: false }
);

const workflowTemplateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    nodes: { type: [workflowNodeSchema], default: [] },
    edges: { type: [workflowEdgeSchema], default: [] },
  },
  { timestamps: true }
);

workflowTemplateSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('WorkflowTemplate', workflowTemplateSchema);
