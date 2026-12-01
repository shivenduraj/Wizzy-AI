const mongoose = require('mongoose');

const presetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    feature: {
      type: String,
      required: true,
      enum: ['generate', 'summarize', 'rewrite', 'grammar', 'ask', 'creative', 'chat'],
      default: 'generate',
    },
    label: {
      type: String,
      required: [true, 'Preset label is required'],
      trim: true,
      maxlength: [40, 'Label cannot exceed 40 characters'],
    },
    promptText: {
      type: String,
      required: [true, 'Prompt text is required'],
      trim: true,
      maxlength: [5000, 'Prompt text cannot exceed 5000 characters'],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

presetSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Preset', presetSchema);
