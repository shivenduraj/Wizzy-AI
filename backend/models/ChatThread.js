const mongoose = require('mongoose');

const sourceSchema = new mongoose.Schema(
  {
    index: { type: Number },
    title: { type: String, trim: true, maxlength: 200 },
    url: { type: String, trim: true, maxlength: 1000 },
    snippet: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const chatMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    text: {
      type: String,
      required: true,
      maxlength: 10000,
    },
    sources: {
      type: [sourceSchema],
      default: [],
    },
  },
  { _id: false, timestamps: { createdAt: true, updatedAt: false } }
);

const chatThreadSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'New Chat',
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

chatThreadSchema.index({ userId: 1, isPinned: -1, updatedAt: -1 });

module.exports = mongoose.model('ChatThread', chatThreadSchema);
