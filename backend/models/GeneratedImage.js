const mongoose = require('mongoose');

const generatedImageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    prompt: {
      type: String,
      required: [true, 'Image prompt is required'],
      trim: true,
      maxlength: 2000,
    },
    styledPrompt: {
      type: String,
      trim: true,
      default: '',
    },
    style: {
      type: String,
      enum: ['none', 'realistic', 'cinematic', '3d', 'anime', 'illustration', 'minimal', 'digital_art'],
      default: 'realistic',
    },
    aspectRatio: {
      type: String,
      enum: ['1:1', '16:9', '9:16', '4:3', '3:4'],
      default: '1:1',
    },
    quality: {
      type: String,
      enum: ['standard', 'hd'],
      default: 'standard',
    },
    provider: {
      type: String,
      default: 'pollinations',
    },
    seed: {
      type: Number,
      default: 0,
    },
    imageDataUrl: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

generatedImageSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('GeneratedImage', generatedImageSchema);
