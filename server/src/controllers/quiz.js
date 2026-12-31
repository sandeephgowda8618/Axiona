const { Quiz } = require('../models/Quiz');
const { QuizAttempt } = require('../models/QuizAttempt');
const { gradeQuiz } = require('../services/quizGrading');
const { AppError } = require('../middleware/errorHandler');

// @desc    Get all quizzes
// @route   GET /api/quizzes
// @access  Public (with optional auth)
const getQuizzes = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const search = req.query.search;
  const subject = req.query.subject;
  const difficulty = req.query.difficulty;
  const category = req.query.category;
  const sortBy = req.query.sortBy || 'createdAt';
  const sortOrder = req.query.sortOrder || 'desc';

  // Build query
  let query = { isActive: true };

  // Text search
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } }
    ];
  }

  // Filters
  if (subject) query.subject = subject;
  if (difficulty) query.difficulty = difficulty;
  if (category) query.category = category;

  // Build sort object
  let sortObj = {};
  sortObj[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const skip = (page - 1) * limit;

  // Execute query
  const quizzes = await Quiz.find(query)
    .select('-questions') // Don't send questions in list view
    .populate('createdBy', 'fullName avatarUrl')
    .sort(sortObj)
    .skip(skip)
    .limit(limit)
    .lean();

  // Get total count for pagination
  const total = await Quiz.countDocuments(query);

  res.json({
    success: true,
    data: quizzes,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
};

// @desc    Get quiz by ID
// @route   GET /api/quizzes/:id
// @access  Public
const getQuiz = async (req, res) => {
  const quiz = await Quiz.findById(req.params.id)
    .populate('createdBy', 'fullName avatarUrl');

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // Only the creator may see answers before submitting
  const data = quiz.toObject();
  if (!req.user || req.user._id !== quiz.createdBy?._id) {
    data.questions = data.questions.map(({ correctAnswer, explanation, ...question }) => question);
  }

  res.json({
    success: true,
    data
  });
};

// @desc    Create new quiz
// @route   POST /api/quizzes
// @access  Private
const createQuiz = async (req, res) => {
  const quiz = await Quiz.create({
    ...req.body,
    createdBy: req.user._id
  });

  await quiz.populate('createdBy', 'fullName avatarUrl');

  res.status(201).json({
    success: true,
    data: quiz
  });
};

// @desc    Update quiz
// @route   PUT /api/quizzes/:id
// @access  Private
const updateQuiz = async (req, res) => {
  const { createdBy, _id, ...changes } = req.body;
  let quiz = await Quiz.findById(req.params.id);

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // Check if user is the creator
  if (quiz.createdBy.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to update this quiz', 403);
  }

  quiz = await Quiz.findByIdAndUpdate(
    req.params.id,
    changes,
    { new: true, runValidators: true }
  ).populate('createdBy', 'fullName avatarUrl');

  res.json({
    success: true,
    data: quiz
  });
};

// @desc    Delete quiz
// @route   DELETE /api/quizzes/:id
// @access  Private
const deleteQuiz = async (req, res) => {
  const quiz = await Quiz.findById(req.params.id);

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // Check if user is the creator
  if (quiz.createdBy.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to delete this quiz', 403);
  }

  await Quiz.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'Quiz deleted successfully'
  });
};

// @desc    Get quiz questions (for taking quiz)
// @route   GET /api/quizzes/:id/questions
// @access  Private
const getQuizQuestions = async (req, res) => {
  const quiz = await Quiz.findById(req.params.id);

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // Return questions without correct answers
  const questions = quiz.questions.map(question => ({
    id: question.id,
    question: question.question,
    type: question.type,
    options: question.options,
    marks: question.marks,
    timeLimit: question.timeLimit,
    difficulty: question.difficulty,
    topics: question.topics
  }));

  res.json({
    success: true,
    data: {
      quiz: {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        duration: quiz.duration,
        totalQuestions: quiz.totalQuestions,
        maxMarks: quiz.maxMarks,
        passingMarks: quiz.passingMarks,
        instructions: quiz.instructions,
        proctoring: quiz.proctoring
      },
      questions
    }
  });
};

// @desc    Submit quiz attempt
// @route   POST /api/quizzes/:id/submit
// @access  Private
const submitQuiz = async (req, res) => {
  const quiz = await Quiz.findById(req.params.id);

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  const { answers, timeSpent } = req.body;
  if (!answers || typeof answers !== 'object') {
    throw new AppError('Answers are required', 400);
  }

  const attemptLimit = quiz.retakeAllowed ? quiz.maxAttempts : 1;
  const previousAttempts = await QuizAttempt.countDocuments({ quizId: quiz._id, userId: req.user._id });
  if (previousAttempts >= attemptLimit) {
    throw new AppError('No attempts left for this quiz', 409);
  }

  const graded = gradeQuiz(quiz, answers);
  const attempt = await QuizAttempt.create({
    ...graded,
    quizId: quiz._id,
    userId: req.user._id,
    timeSpent: Math.max(0, Number(timeSpent) || 0)
  });

  res.status(201).json({
    success: true,
    data: {
      attemptId: attempt.id,
      score: graded.score,
      obtainedMarks: graded.score,
      totalMarks: graded.totalMarks,
      percentage: graded.percentage,
      passed: graded.passed,
      status: graded.status,
      totalQuestions: quiz.questions.length,
      correctAnswers: graded.results.filter(r => r.isCorrect).length,
      timeSpent: attempt.timeSpent,
      results: quiz.showResults ? graded.results : undefined
    }
  });
};

// @desc    List the signed-in student's attempts
// @route   GET /api/quizzes/attempts/me
// @access  Private
const getMyAttempts = async (req, res) => {
  const attempts = await QuizAttempt.find({ userId: req.user._id })
    .populate('quizId', 'title subject difficulty')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: attempts });
};

// @desc    Distinct filter values
// @route   GET /api/quizzes/meta/(categories|subjects|tags)
// @access  Public
const getQuizMeta = (field) => async (req, res) => {
  const values = await Quiz.distinct(field, { isActive: true });
  res.json({ success: true, data: values.sort() });
};

module.exports = {
  getQuizzes,
  getQuiz,
  createQuiz,
  updateQuiz,
  deleteQuiz,
  getQuizQuestions,
  submitQuiz,
  getMyAttempts,
  getQuizMeta
};
