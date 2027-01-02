const { Quiz } = require('../models/Quiz');
const { QuizAttempt } = require('../models/QuizAttempt');
const { gradeQuiz, summarise } = require('../services/quizGrading');
const { readChoice, toQuiz } = require('../services/quizMaker');
const ragClient = require('../services/ragClient');
const { AppError } = require('../middleware/errorHandler');
const { isAdminEmail } = require('../middleware/auth');

/** Quizzes a person may see: shared ones, and the ones they made themselves */
const visibleTo = (user) => ({ $or: [{ isPrivate: { $ne: true } }, ...(user ? [{ createdBy: user._id }] : [])] });
const findVisible = (req) => Quiz.findOne({ _id: req.params.id, ...visibleTo(req.user) });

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
  let query = { isActive: true, $and: [visibleTo(req.user)] };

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
  const quiz = await findVisible(req)
    .populate('createdBy', 'fullName avatarUrl');

  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // Only the author of a shared quiz may see answers before submitting
  const data = quiz.toObject();
  if (quiz.isPrivate || !req.user || req.user._id !== quiz.createdBy?._id) {
    data.questions = data.questions.map(({ correctAnswer, explanation, rubric, source, ...question }) => question);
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
    // Only admins publish quizzes for everyone
    isPrivate: !isAdminEmail(req.user.email),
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
  const { createdBy, _id, isPrivate, ...changes } = req.body;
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
  const quiz = await findVisible(req);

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
        isTimeLimited: quiz.isTimeLimited,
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
  const quiz = await findVisible(req);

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
    .select('-results.points -results.userAnswer')
    .populate('quizId', 'title subject difficulty')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: attempts });
};

const findOwnAttempt = async (req) => {
  const attempt = await QuizAttempt.findOne({ _id: req.params.attemptId, userId: req.user._id });
  if (!attempt) throw new AppError('Result not found', 404);
  return attempt;
};

/** One attempt with its questions, for the results page */
const describeAttempt = async (attempt) => {
  const quiz = await Quiz.findById(attempt.quizId).lean();
  const questions = new Map((quiz?.questions || []).map(question => [question.id, question]));
  const { results, ...summary } = attempt.toObject();
  return {
    ...summary,
    title: quiz?.title || 'Deleted quiz',
    results: results.map(result => {
      const question = questions.get(result.questionId);
      if (!question) return result;
      const { question: text, type, source, correctAnswer, explanation, rubric } = question;
      return {
        ...result,
        question: text,
        type,
        source,
        canBeMarked: result.isCorrect === null && !!rubric?.length,
        ...(quiz.showResults && { correctAnswer, explanation })
      };
    })
  };
};

// @desc    One of the student's own attempts
// @route   GET /api/quizzes/attempts/:attemptId
// @access  Private
const getAttempt = async (req, res) => {
  res.json({ success: true, data: await describeAttempt(await findOwnAttempt(req)) });
};

const marking = new Map();

/** Marks the written answers one by one and saves each, so a failure loses nothing already marked. */
const markAttempt = async (attempt) => {
  const quiz = await Quiz.findById(attempt.quizId);
  if (!quiz) throw new AppError('This quiz was deleted', 404);
  for (const result of attempt.results.filter(entry => entry.isCorrect === null)) {
    const question = quiz.questions.find(entry => entry.id === result.questionId);
    if (!question?.rubric?.length) continue;
    const { points, marks, feedback, confidence } = await ragClient.markAnswer({
      question: question.question,
      rubric: question.rubric.map(({ name, expected, marks: worth }) => ({ name, expected, marks: worth })),
      answer: String(result.userAnswer).slice(0, 8000)
    });
    Object.assign(result, { points, feedback, confidence, marks, isCorrect: marks === result.maxMarks });
    Object.assign(attempt, summarise(attempt.results, quiz.passingMarks));
    await attempt.save();
  }
  return attempt;
};

// @desc    Mark the written answers of an attempt
// @route   POST /api/quizzes/attempts/:attemptId/mark
// @access  Private
const markWritten = async (req, res) => {
  const attempt = await findOwnAttempt(req);
  // Two requests for the same attempt share the work
  if (!marking.has(attempt.id)) marking.set(attempt.id, markAttempt(attempt).finally(() => marking.delete(attempt.id)));
  res.json({ success: true, data: await describeAttempt(await marking.get(attempt.id)) });
};

const makingQuiz = new Set();

// @desc    Make a quiz from the student's own selection
// @route   POST /api/quizzes/generate
// @access  Private
const generateQuiz = async (req, res) => {
  const choice = readChoice(req.body);
  const userId = req.user._id;
  if (makingQuiz.has(userId)) throw new AppError('You are already making a quiz. Wait for it to finish.', 409);
  makingQuiz.add(userId);
  // Stop writing questions when the student leaves
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  const send = (event) => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(event)}\n`); };
  try {
    const upstream = await ragClient.makeQuiz(choice, abort.signal);
    res.set({ 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache, no-transform' });
    let buffered = '';
    let isDone = false;
    for await (const chunk of upstream.setEncoding('utf8')) {
      buffered += chunk;
      const lines = buffered.split('\n');
      buffered = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line);
        if (event.type !== 'done') {
          isDone = isDone || event.type === 'error';
          send(event);
          continue;
        }
        const subject = typeof req.body.subject === 'string' && req.body.subject.trim() ? req.body.subject.trim() : 'your own text';
        const title = typeof req.body.title === 'string' && req.body.title.trim() ? req.body.title.trim() : `Quiz on ${subject}`;
        const quiz = await Quiz.create(toQuiz({
          questions: event.questions, title, subject, level: choice.level, isTimeLimited: req.body.timed === true, userId
        }));
        isDone = true;
        send({ type: 'done', quizId: quiz.id, questions: quiz.totalQuestions, requested: event.requested });
      }
    }
    if (!isDone) send({ type: 'error', message: 'The quiz was cut off. Please try again.' });
  } catch (error) {
    if (!res.headersSent) throw error;
    if (!abort.signal.aborted) {
      console.error('Quiz generation failed:', error);
      send({ type: 'error', message: 'The quiz could not be saved. Please try again.' });
    }
  } finally {
    makingQuiz.delete(userId);
  }
  res.end();
};

// @desc    Distinct filter values
// @route   GET /api/quizzes/meta/(categories|subjects|tags)
// @access  Public
const getQuizMeta = (field) => async (req, res) => {
  const values = await Quiz.distinct(field, { isActive: true, isPrivate: { $ne: true } });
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
  getAttempt,
  markWritten,
  generateQuiz,
  getQuizMeta
};
