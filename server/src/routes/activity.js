const { Router } = require('express');
const { protect } = require('../middleware/auth');
const { StudyDay, StudyItem } = require('../models/StudyActivity');
const { QuizAttempt } = require('../models/QuizAttempt');
const pipelineDatabase = require('../services/pipelineDatabase');

const router = Router();
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SECONDS = 120; // the app reports about every 30 seconds

const isDay = (value) => typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(value));
const shift = (day, days) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
const isAmount = (value) => Number.isFinite(value) && value >= 0;

/** Monday to Sunday of the week that contains the day */
const weekOf = (day) => {
  const monday = shift(day, -((new Date(day).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => shift(monday, index));
};

/** Days studied in a row, counting today only once something was studied */
const streakOn = (day, studied) => {
  let current = studied.has(day) ? day : shift(day, -1);
  let streak = 0;
  while (studied.has(current)) {
    streak += 1;
    current = shift(current, -1);
  }
  return streak;
};

router.post('/', protect, async (req, res, next) => {
  try {
    const { day, seconds = 0, item } = req.body;
    if (!isDay(day) || !isAmount(seconds)) {
      return res.status(400).json({ success: false, message: 'A day and a number of seconds are required' });
    }
    if (item && (typeof item.id !== 'string' || !item.id || typeof item.title !== 'string' || !item.title ||
        !['material', 'book', 'video', 'playlist'].includes(item.kind) || !isAmount(item.position ?? 0) || !isAmount(item.total ?? 0))) {
      return res.status(400).json({ success: false, message: 'The item is not valid' });
    }
    const userId = String(req.user._id);
    const spent = Math.min(seconds, MAX_SECONDS);

    if (spent) await StudyDay.updateOne({ userId, day }, { $inc: { seconds: spent } }, { upsert: true });
    if (item) {
      const position = item.position ?? 0;
      await StudyItem.updateOne(
        { userId, itemId: item.id },
        {
          $set: {
            kind: item.kind,
            title: item.title.slice(0, 300),
            position,
            ...(typeof item.fileId === 'string' && { fileId: item.fileId }),
            ...(item.total && { total: item.total })
          },
          $max: { furthest: position },
          $inc: { seconds: spent }
        },
        { upsert: true }
      );
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/summary', protect, async (req, res, next) => {
  try {
    const { day } = req.query;
    if (!isDay(day)) return res.status(400).json({ success: false, message: 'A day is required' });
    const userId = String(req.user._id);
    const [days, items, lastQuiz, notes] = await Promise.all([
      StudyDay.find({ userId, day: { $gte: shift(day, -400), $lte: shift(day, 7) } }).lean(),
      StudyItem.find({ userId }).sort({ updatedAt: -1 }).limit(1000).lean(),
      QuizAttempt.findOne({ userId, status: 'graded' }).sort({ createdAt: -1 }).lean(),
      pipelineDatabase.getNotesStats(userId)
    ]);
    const secondsOn = new Map(days.map((entry) => [entry.day, entry.seconds]));
    return res.json({
      success: true,
      data: {
        week: weekOf(day).map((date) => ({ day: date, seconds: secondsOn.get(date) || 0 })),
        streak: streakOn(day, new Set(days.filter((entry) => entry.seconds >= 60).map((entry) => entry.day))),
        notes: notes.total,
        lastQuiz: lastQuiz && { percentage: Math.round(lastQuiz.percentage), at: lastQuiz.createdAt },
        items: items.map(({ itemId, kind, title, fileId, position, furthest, total, updatedAt }) => (
          { id: itemId, kind, title, fileId, position, furthest, total, updatedAt }
        ))
      }
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
