const mongoose = require('mongoose');

const columnStatSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: ['number', 'string', 'date', 'boolean', 'mixed'], default: 'string' },
    missingCount: { type: Number, default: 0 },
    uniqueCount: { type: Number, default: 0 },
    min: { type: Number },
    max: { type: Number },
    mean: { type: Number },
  },
  { _id: false }
);

const dataAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    rowCount: { type: Number, default: 0 },
    columnCount: { type: Number, default: 0 },
    columns: { type: [columnStatSchema], default: [] },
    question: { type: String, default: '', maxlength: 1000 },
    insights: { type: String, default: '' },
  },
  { timestamps: true }
);

dataAnalysisSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('DataAnalysis', dataAnalysisSchema);
