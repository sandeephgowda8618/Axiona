const mongoose = require('mongoose');
const { Schema } = mongoose;

/** Seconds a student studied on one calendar day (their local date). */
const StudyDaySchema = new Schema({
  userId: { type: String, ref: 'User', required: true },
  day: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  seconds: { type: Number, default: 0, min: 0 }
});
StudyDaySchema.index({ userId: 1, day: 1 }, { unique: true });

/** How far a student got in one PDF, book or video. */
const StudyItemSchema = new Schema({
  userId: { type: String, ref: 'User', required: true },
  itemId: { type: String, required: true },
  kind: { type: String, enum: ['material', 'book', 'video', 'playlist'], required: true },
  title: { type: String, required: true, maxlength: 300 },
  fileId: { type: String, default: null },
  // A page, seconds into a video, or a lecture number in a playlist
  position: { type: Number, default: 0, min: 0 },
  furthest: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 },
  seconds: { type: Number, default: 0, min: 0 }
}, { timestamps: true });
StudyItemSchema.index({ userId: 1, itemId: 1 }, { unique: true });
StudyItemSchema.index({ userId: 1, updatedAt: -1 });

module.exports = {
  StudyDay: mongoose.model('StudyDay', StudyDaySchema),
  StudyItem: mongoose.model('StudyItem', StudyItemSchema)
};
