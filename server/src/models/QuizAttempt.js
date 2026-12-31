const mongoose = require('mongoose');
const { Schema } = mongoose;

const QuizAttemptSchema = new Schema({
  quizId: { type: Schema.Types.ObjectId, ref: 'Quiz', required: true },
  userId: { type: String, ref: 'User', required: true }, // User id
  results: [{
    _id: false,
    questionId: { type: String, required: true },
    userAnswer: Schema.Types.Mixed,
    // null = written answer that still needs rubric grading
    isCorrect: { type: Boolean, default: null },
    marks: { type: Number, required: true },
    maxMarks: { type: Number, required: true },
    // Written answers, after marking
    points: { type: [{ _id: false, name: String, status: String, marks: Number, maxMarks: Number, comment: String }], default: undefined },
    feedback: String,
    confidence: { type: String, enum: ['high', 'low'] }
  }],
  score: { type: Number, required: true },
  totalMarks: { type: Number, required: true },
  percentage: { type: Number, required: true },
  passed: { type: Boolean, required: true },
  status: { type: String, enum: ['graded', 'needs-review'], required: true },
  timeSpent: { type: Number, min: 0, default: 0 } // seconds
}, { timestamps: true });

QuizAttemptSchema.index({ userId: 1, createdAt: -1 });
QuizAttemptSchema.index({ quizId: 1, userId: 1 });

module.exports = { QuizAttempt: mongoose.model('QuizAttempt', QuizAttemptSchema) };
