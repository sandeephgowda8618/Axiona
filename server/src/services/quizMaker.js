const { AppError } = require('../middleware/errorHandler');

const LEVELS = { easy: 'Beginner', medium: 'Intermediate', hard: 'Advanced' };
const MINUTES = { 'single-choice': { easy: 1, medium: 1.5, hard: 2.5 }, essay: { easy: 3, medium: 6, hard: 12 } };

const optionalText = (value, label, longest) => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > longest) throw new AppError(`${label} is not valid`, 400);
  return value.trim() || null;
};

const count = (value, label, most) => {
  const number = Number(value ?? 0);
  if (!Number.isInteger(number) || number < 0 || number > most) throw new AppError(`${label} must be between 0 and ${most}`, 400);
  return number;
};

/** What the student chose, checked and in the shape the AI service expects. */
const readChoice = (body = {}) => {
  const choice = {
    course: optionalText(body.course, 'The subject', 50),
    pdf_id: optionalText(body.pdfId, 'The PDF', 200),
    text: optionalText(body.text, 'The text', 20000),
    level: body.level,
    mcq: count(body.mcq, 'Multiple-choice questions', 20),
    written: count(body.written, 'Written questions', 10)
  };
  if ([choice.course, choice.pdf_id, choice.text].filter(Boolean).length !== 1) throw new AppError('Choose a subject, a PDF or your own text', 400);
  if (!Object.hasOwn(LEVELS, String(choice.level))) throw new AppError('Choose easy, medium or hard', 400);
  if (!choice.mcq && !choice.written) throw new AppError('Choose at least one question', 400);
  if (choice.course) {
    const units = body.units ?? [];
    if (!Array.isArray(units) || units.length > 10 || units.some((unit) => !Number.isInteger(unit) || unit < 1 || unit > 10)) throw new AppError('The units are not valid', 400);
    Object.assign(choice, { units, topic: optionalText(body.topic, 'The topic', 200), per_unit: body.perUnit === true });
  }
  if (choice.pdf_id) {
    const first = count(body.firstPage || 1, 'The first page', 100000) || 1;
    const last = body.lastPage ? count(body.lastPage, 'The last page', 100000) : null;
    if (last !== null && last < first) throw new AppError('The last page comes before the first page', 400);
    Object.assign(choice, { first_page: first, last_page: last });
  }
  return choice;
};

/** A quiz document from the AI service's questions. It belongs to the student who asked for it. */
const toQuiz = ({ questions, title, subject, level, isTimeLimited, userId }) => {
  const minutes = questions.reduce((sum, question) => sum + MINUTES[question.type][question.difficulty], 0);
  const maxMarks = questions.reduce((sum, question) => sum + question.marks, 0);
  return {
    title: title.slice(0, 200),
    description: `Made from ${subject}`.slice(0, 1000),
    subject: subject.slice(0, 100),
    category: 'Made for you',
    difficulty: LEVELS[level],
    totalQuestions: questions.length,
    maxMarks,
    passingMarks: Math.ceil(maxMarks * 0.4),
    duration: Math.min(180, Math.max(5, Math.ceil(minutes))),
    isTimeLimited,
    maxAttempts: 10,
    isPrivate: true,
    createdBy: userId,
    questions: questions.map((question) => ({
      ...question,
      explanation: question.explanation || (question.type === 'essay' ? 'Compare your answer with the model answer.' : `The correct answer is: ${question.correctAnswer}`),
      timeLimit: Math.max(30, MINUTES[question.type][question.difficulty] * 60)
    }))
  };
};

module.exports = { readChoice, toQuiz };
