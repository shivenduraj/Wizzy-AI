const mongoose = require('mongoose');

const userMemorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    fact: {
      type: String,
      required: [true, 'Memory fact is required'],
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      enum: ['preference', 'workflow', 'style', 'background'],
      default: 'preference',
    },
    enabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

userMemorySchema.index({ userId: 1, enabled: 1, updatedAt: -1 });

module.exports = mongoose.model('UserMemory', userMemorySchema);
