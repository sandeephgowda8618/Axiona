const pipelineDatabase = require('../services/pipelineDatabase');
const ragClient = require('../services/ragClient');
const { buildPlan, GOALS, RATINGS } = require('../services/roadmapPlanner');
const { Quiz } = require('../models/Quiz');
const { QuizAttempt } = require('../models/QuizAttempt');
const { StudyItem } = require('../models/StudyActivity');
const { Video } = require('../models/Video');
const { AppError } = require('../middleware/errorHandler');

const VERSION = 2; // version 1 came from the old agents and has another shape
const VIDEO_TOPICS = {
  OS: ['Operating Systems'], CN: ['Computer Networks'], DBMS: ['Database Management Systems'], DBT: ['Database Management Systems'],
  CD: ['Compiler Design'], DSA: ['Data Structures and Algorithms'], DAA: ['Data Structures and Algorithms'], WT: ['Web Development'],
  DDCO: ['Digital Logic Design'], AFLL: ['Theory of Computation'], ML: ['Artificial Intelligence', 'Data Science'], SE: ['Software Engineering'],
  MPCA: ['Microprocessors and Microcontrollers'], IOT: ['Internet of Things'], CC: ['Cloud Computing'], OOAD: ['Object Oriented Programming'],
  CNS: ['Cyber Security'], 'Info Sec': ['Cyber Security'], DA: ['Data Science'], BD: ['Data Science']
};

const collection = async (name) => {
  await pipelineDatabase.connect();
  return pipelineDatabase.db.collection(name);
};

const plain = (name) => String(name).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

/** The course's readable files, sorted into its units */
const findUnits = async (course) => {
  const names = new Set(course.names.map(plain));
  const materials = await collection('pes_materials');
  const subjects = (await materials.distinct('subject')).filter((subject) => names.has(plain(subject)));
  const files = await materials.find({ subject: { $in: subjects }, hidden: { $ne: true }, gridfs_id: { $ne: null } })
    .project({ title: 1, unit: 1, pages: 1, gridfs_id: 1 }).toArray();
  const byUnit = new Map();
  for (const file of files) {
    const unit = Number(file.unit);
    if (!Number.isInteger(unit) || unit < 1) continue;
    if (!byUnit.has(unit)) byUnit.set(unit, []);
    byUnit.get(unit).push({
      id: String(file._id),
      title: file.title.replace(/^.*? - (?=Unit \d)/, '').replace(/^Unit \d+:\s*/, ''),
      fullTitle: file.title,
      fileId: String(file.gridfs_id),
      pages: file.pages || 0
    });
  }
  return [...byUnit.entries()].sort(([a], [b]) => a - b).map(([unit, lectures]) => ({
    unit,
    title: course.units.find((entry) => entry.unit === unit)?.title || `Unit ${unit}`,
    lectures: lectures.sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }))
  }));
};

/** Every marked answer about this course, newest first */
const findAnswers = async (userId, units) => {
  const unitOf = new Map(units.flatMap(({ unit, lectures }) => lectures.map(({ id }) => [id, unit])));
  const attempts = await QuizAttempt.find({ userId }).sort({ createdAt: -1 }).limit(200).lean();
  const quizzes = await Quiz.find({ _id: { $in: attempts.map(({ quizId }) => quizId) } }).select('questions').lean();
  const questions = new Map(quizzes.map((quiz) => [String(quiz._id), new Map(quiz.questions.map((entry) => [entry.id, entry]))]));
  return attempts.flatMap(({ quizId, results }) => results.flatMap((result) => {
    const question = questions.get(String(quizId))?.get(result.questionId);
    const unit = unitOf.get(question?.source?.pdfId);
    if (!unit || result.isCorrect === null || !result.maxMarks) return [];
    return [{ unit, topic: question.topics?.[0] || question.source.title, share: result.marks / result.maxMarks, pdfId: question.source.pdfId, page: question.source.page }];
  }));
};

const describe = async (roadmap) => {
  const userId = roadmap.user_id;
  const all = await findUnits(roadmap.course);
  const units = all.filter(({ unit }) => roadmap.units.includes(unit));
  const [answers, opened, videos] = await Promise.all([
    findAnswers(userId, units),
    StudyItem.find({ userId, kind: 'material' }).lean(),
    Video.find({ topicTags: { $in: VIDEO_TOPICS[roadmap.course.short] || [] } }).select('title channelName').limit(3).lean()
  ]);
  const finishedReading = new Set(opened.filter(({ furthest, total }) => total && furthest / total >= 0.9).map(({ itemId }) => itemId));
  const done = new Set(roadmap.done);
  const undone = new Set(roadmap.undone);
  const withProgress = units.map((unit) => ({
    ...unit,
    lectures: unit.lectures.map((lecture) => ({ ...lecture, isDone: done.has(lecture.id) || (finishedReading.has(lecture.id) && !undone.has(lecture.id)) }))
  }));
  return {
    course: { code: roadmap.course.code, name: roadmap.course.name },
    goal: roadmap.goal,
    hoursPerWeek: roadmap.hours_per_week,
    deadline: roadmap.deadline,
    ratings: roadmap.ratings,
    ...buildPlan({ goal: roadmap.goal, hoursPerWeek: roadmap.hours_per_week, deadline: roadmap.deadline, ratings: roadmap.ratings, units: withProgress, answers }),
    videos: videos.map(({ _id, title, channelName }) => ({ id: String(_id), title, channel: channelName }))
  };
};

const findOwn = async (req) => {
  const roadmap = await (await collection('roadmaps')).findOne({ user_id: String(req.user._id), version: VERSION });
  if (!roadmap) throw new AppError('You have no roadmap yet', 404);
  return roadmap;
};

// @route   GET /api/roadmap
const getRoadmap = async (req, res) => {
  res.json({ success: true, data: await describe(await findOwn(req)) });
};

// @route   PUT /api/roadmap   Creates the student's roadmap or replaces it. Finished lectures are kept for the same course.
const saveRoadmap = async (req, res) => {
  const { course: code, goal, hoursPerWeek, deadline = null, ratings = {}, units: chosen = [] } = req.body || {};
  if (!Object.hasOwn(GOALS, String(goal))) throw new AppError('Choose a goal', 400);
  if (!Number.isInteger(hoursPerWeek) || hoursPerWeek < 1 || hoursPerWeek > 60) throw new AppError('Hours per week must be between 1 and 60', 400);
  if (deadline !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || Number.isNaN(Date.parse(deadline)))) throw new AppError('The date is not valid', 400);
  if (deadline !== null && Date.parse(`${deadline}T23:59:59`) < Date.now()) throw new AppError('The date has already passed', 400);
  if (!Array.isArray(chosen) || !ratings || typeof ratings !== 'object') throw new AppError('The units are not valid', 400);

  const found = (await ragClient.curriculum()).courses.find((entry) => entry.code === code);
  if (!found) throw new AppError('Choose a subject', 400);
  const course = {
    code: found.code, name: found.name, short: found.short,
    names: [found.name, found.short, ...found.aliases],
    units: found.units.map(({ unit, title }) => ({ unit, title }))
  };
  const available = (await findUnits(course)).map(({ unit }) => unit);
  const units = chosen.length ? available.filter((unit) => chosen.includes(unit)) : available;
  if (!units.length) throw new AppError('There are no lectures for this subject yet', 409);

  const userId = String(req.user._id);
  const roadmaps = await collection('roadmaps');
  const previous = await roadmaps.findOne({ user_id: userId, version: VERSION });
  const isSame = previous?.course.code === course.code;
  const now = new Date().toISOString();
  await roadmaps.updateOne({ user_id: userId, version: VERSION }, {
    $set: {
      course, goal, deadline, units,
      hours_per_week: hoursPerWeek,
      ratings: Object.fromEntries(units.map((unit) => [unit, RATINGS[ratings[unit]] === undefined ? 0 : Number(ratings[unit])])),
      done: isSame ? previous.done : [],
      undone: isSame ? previous.undone : [],
      last_updated: now
    },
    $setOnInsert: { created_at: now }
  }, { upsert: true });
  res.json({ success: true, data: await describe(await findOwn(req)) });
};

// @route   PATCH /api/roadmap/lectures   { ids: [...], isDone: true }
const markLectures = async (req, res) => {
  const { ids, isDone } = req.body || {};
  const roadmap = await findOwn(req);
  const known = new Set((await findUnits(roadmap.course)).flatMap(({ lectures }) => lectures.map(({ id }) => id)));
  if (!Array.isArray(ids) || !ids.length || typeof isDone !== 'boolean' || !ids.every((id) => known.has(id))) {
    throw new AppError('These lectures are not in your roadmap', 400);
  }
  const [add, remove] = isDone ? ['done', 'undone'] : ['undone', 'done'];
  await (await collection('roadmaps')).updateOne({ _id: roadmap._id }, {
    $addToSet: { [add]: { $each: ids } },
    $pull: { [remove]: { $in: ids } },
    $set: { last_updated: new Date().toISOString() }
  });
  res.json({ success: true, data: await describe(await findOwn(req)) });
};

// @route   DELETE /api/roadmap
const deleteRoadmap = async (req, res) => {
  await (await collection('roadmaps')).deleteOne({ user_id: String(req.user._id), version: VERSION });
  res.json({ success: true });
};

module.exports = { getRoadmap, saveRoadmap, markLectures, deleteRoadmap };
