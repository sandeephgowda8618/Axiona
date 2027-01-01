/**
 * Turns what the student chose, their reading and their quiz results into a dated study plan.
 * Nothing here is stored: the plan is worked out again each time, so it always follows the latest results.
 */
const GOALS = { exam: 2, understand: 2.5, revise: 1 }; // minutes per page
const RATINGS = [0, 0.4, 0.75]; // new to me, know some of it, know it well
const PRACTICE_HOURS = 1;
const ENOUGH_ANSWERS = 2;
const RECENT_ANSWERS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

const round = (hours) => Math.round(hours * 10) / 10;

/** Share of marks in the latest answers. Newer answers count more. */
const measure = (answers) => {
  const recent = answers.slice(0, RECENT_ANSWERS);
  if (recent.length < ENOUGH_ANSWERS) return null;
  let sum = 0;
  let weights = 0;
  recent.forEach(({ share }, index) => {
    const weight = 0.9 ** index;
    sum += share * weight;
    weights += weight;
  });
  return sum / weights;
};

/** Topics whose latest answer lost at least half of its marks */
const weakTopics = (answers) => {
  const latest = new Map();
  for (const answer of answers.slice(0, RECENT_ANSWERS)) {
    const key = answer.topic.toLowerCase();
    if (!latest.has(key)) latest.set(key, answer);
  }
  return [...latest.values()].filter(({ share }) => share < 0.5).slice(0, 3)
    .map(({ topic, pdfId, page }) => ({ topic, pdfId, page }));
};

/** Less time for what the student already knows */
const effort = (known) => (known >= 0.8 ? 0.4 : known >= 0.5 ? 0.7 : 1);

/**
 * units: [{ unit, title, lectures: [{ id, title, fileId, pages, isDone }] }]
 * answers: [{ unit, topic, share, pdfId, page }], newest first
 */
const buildPlan = ({ goal, hoursPerWeek, deadline, ratings = {}, units, answers = [], today = new Date() }) => {
  let hoursBefore = 0;
  let hasCurrent = false;
  const planned = units.map(({ unit, title, lectures }) => {
    const own = answers.filter((answer) => answer.unit === unit);
    const measured = measure(own);
    const known = measured ?? RATINGS[ratings[unit] ?? 0];
    const isRead = lectures.every((lecture) => lecture.isDone);
    const needsReview = isRead && measured !== null && measured < 0.5;
    const unread = lectures.filter((lecture) => !lecture.isDone).reduce((sum, { pages }) => sum + (pages || 0), 0);
    const isDone = isRead && !needsReview;
    const hours = isDone ? 0 : round(((unread * GOALS[goal]) / 60 + PRACTICE_HOURS) * effort(known));
    const state = isDone ? 'done' : hasCurrent ? 'later' : 'now';
    if (!isDone) hasCurrent = true;
    const week = isDone ? null : [Math.floor(hoursBefore / hoursPerWeek) + 1, Math.max(1, Math.ceil((hoursBefore + hours) / hoursPerWeek))];
    hoursBefore += hours;
    return {
      unit, title, state, needsReview, hours, week, lectures,
      known: Math.round(known * 100),
      source: measured === null ? 'rating' : 'quiz',
      answers: own.length,
      weak: weakTopics(own)
    };
  });
  const hoursLeft = round(hoursBefore);
  const plan = { units: planned, hoursLeft, weeksLeft: Math.ceil(hoursLeft / hoursPerWeek) };
  if (deadline && hoursLeft) {
    const weeks = Math.max(0, (Date.parse(`${deadline}T23:59:59`) - today.getTime()) / DAY_MS / 7);
    plan.hoursAvailable = round(weeks * hoursPerWeek);
    plan.isOnTime = hoursLeft <= plan.hoursAvailable;
    plan.hoursPerWeekNeeded = weeks ? Math.ceil(hoursLeft / Math.max(weeks, 1 / 7)) : null;
  }
  return plan;
};

module.exports = { buildPlan, GOALS, RATINGS };
