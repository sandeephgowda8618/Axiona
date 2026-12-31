const isBlank = (answer) =>
  answer === undefined || answer === null || answer === '' || (Array.isArray(answer) && answer.length === 0);

const text = (value) => String(value).trim().toLowerCase();

const sameSet = (a, b) => {
  const left = new Set(a.map(text));
  const right = new Set(b.map(text));
  return left.size === right.size && [...left].every(item => right.has(item));
};

/** true / false, or null when the answer needs rubric grading. */
const checkAnswer = (question, answer) => {
  if (isBlank(answer)) return false;
  const expected = question.correctAnswer;
  if (question.type === 'essay') return null;
  if (question.type === 'numerical') {
    const given = Number(answer);
    const target = Number(expected);
    return Number.isFinite(given) && Math.abs(given - target) <= Math.max(1e-9, Math.abs(target) * 1e-6);
  }
  if (Array.isArray(expected) || Array.isArray(answer)) {
    return sameSet([].concat(expected), [].concat(answer));
  }
  return text(expected) === text(answer);
};

/** Accepts { questionId: answer } or [{ questionId, answer }]. */
const normaliseAnswers = (answers) => {
  if (Array.isArray(answers)) return new Map(answers.map(item => [String(item.questionId), item.answer]));
  return new Map(Object.entries(answers || {}));
};

/** Score, percentage and status from the marked answers. */
const summarise = (results, passingMarks) => {
  const score = results.reduce((sum, r) => sum + r.marks, 0);
  const totalMarks = results.reduce((sum, r) => sum + r.maxMarks, 0);
  return {
    score,
    totalMarks,
    percentage: totalMarks ? Math.round((score / totalMarks) * 100) : 0,
    passed: score >= passingMarks,
    status: results.some(r => r.isCorrect === null) ? 'needs-review' : 'graded'
  };
};

const gradeQuiz = (quiz, rawAnswers) => {
  const answers = normaliseAnswers(rawAnswers);
  const results = quiz.questions.map(question => {
    const userAnswer = answers.get(question.id) ?? null;
    const isCorrect = checkAnswer(question, userAnswer);
    return {
      questionId: question.id,
      userAnswer,
      correctAnswer: question.correctAnswer,
      explanation: question.explanation,
      isCorrect,
      marks: isCorrect ? question.marks : 0,
      maxMarks: question.marks
    };
  });
  return { results, ...summarise(results, quiz.passingMarks) };
};

module.exports = { gradeQuiz, checkAnswer, summarise };
