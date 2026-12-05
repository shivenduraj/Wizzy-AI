const mongoose = require('mongoose');

const ALLOWED_FEATURES = [
  'AI Text Generation',
  'Text Summarization',
  'Content Rewriting',
  'Grammar Correction',
  'Question Answering',
  'Creative Content Generation',
  'AI Chat',
  'Image Analysis',
  'Code Assistant',
];

const aiHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    feature: {
      type: String,
      required: [true, 'AI feature name is required'],
      enum: ALLOWED_FEATURES,
    },
    userInput: {
      type: String,
      required: [true, 'User input is required'],
      trim: true,
      maxlength: [5000, 'Input cannot exceed 5000 characters'],
    },
    aiResponse: {
      type: String,
      required: [true, 'AI response is required'],
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    isShared: {
      type: Boolean,
      default: false,
    },
    shareId: {
      type: String,
      sparse: true,
      index: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    sources: {
      type: [
        {
          index: Number,
          title: String,
          url: String,
          snippet: String,
        },
      ],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

aiHistorySchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('AIHistory', aiHistorySchema);
module.exports.ALLOWED_FEATURES = ALLOWED_FEATURES;
