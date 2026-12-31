const express = require('express');
const { protect, optionalAuth } = require('../middleware/auth');
const {
  getQuizzes,
  getQuiz,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  getQuizQuestions,
  submitQuiz,
  getMyAttempts,
  getAttempt,
  markWritten,
  generateQuiz,
  getQuizMeta
} = require('../controllers/quiz');

const router = express.Router();

// Quiz routes
router.route('/')
  .get(optionalAuth, getQuizzes)
  .post(protect, createQuiz);

// Fixed paths must come before /:id
router.get('/meta/categories', getQuizMeta('category'));
router.get('/meta/subjects', getQuizMeta('subject'));
router.get('/meta/tags', getQuizMeta('tags'));
router.get('/attempts/me', protect, getMyAttempts);
router.get('/attempts/:attemptId', protect, getAttempt);
router.post('/attempts/:attemptId/mark', protect, markWritten);
router.post('/generate', protect, generateQuiz);

router.route('/:id')
  .get(optionalAuth, getQuiz)
  .put(protect, updateQuiz)
  .delete(protect, deleteQuiz);

// Quiz taking routes
router.get('/:id/questions', protect, getQuizQuestions);
router.post('/:id/submit', protect, submitQuiz);

module.exports = router;
