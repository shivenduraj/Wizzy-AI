const mongoose = require('mongoose');

const slideSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    bullets: { type: [String], default: [] },
    speakerNotes: { type: String, default: '', maxlength: 1500 },
  },
  { _id: false }
);

const presentationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    topic: { type: String, required: true, trim: true, maxlength: 1500 },
    theme: {
      type: String,
      enum: ['clean-blue', 'slate-dark', 'emerald-minimal'],
      default: 'clean-blue',
    },
    slides: { type: [slideSchema], default: [] },
  },
  { timestamps: true }
);

presentationSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('Presentation', presentationSchema);
