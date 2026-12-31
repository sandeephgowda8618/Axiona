const { StudyDay, StudyItem } = require('../models/StudyActivity');
const { Quiz } = require('../models/Quiz');
const { QuizAttempt } = require('../models/QuizAttempt');
const { SavedVideo } = require('../models/SavedVideo');
const { LikedVideo } = require('../models/LikedVideo');
const { WatchHistory } = require('../models/WatchHistory');
const { Highlight } = require('../models/Highlight');
const pipelineDatabase = require('./pipelineDatabase');

/** Everything a student creates by studying. Export and delete both use this list, so they always match. */
const MODELS = { studyDays: StudyDay, progress: StudyItem, quizAttempts: QuizAttempt, savedVideos: SavedVideo, likedVideos: LikedVideo, watchHistory: WatchHistory, highlights: Highlight };
const CONTENT = { notes: 'notes', savedFiles: 'saved_materials', tutorConversations: 'chat_history', roadmaps: 'roadmaps' };

const ownedBy = (userId) => ({ $or: [{ userId }, { user_id: userId }, { 'user_profile.user_id': userId }] });

const mapValues = async (object, run) =>
  Object.fromEntries(await Promise.all(Object.entries(object).map(async ([name, value]) => [name, await run(value)])));

const exportStudyData = async (userId) => {
  await pipelineDatabase.connect();
  return {
    ...(await mapValues(MODELS, (model) => model.find({ userId }).lean())),
    quizzes: await Quiz.find({ createdBy: userId, isPrivate: true }).lean(),
    ...(await mapValues(CONTENT, (name) => pipelineDatabase.db.collection(name).find(ownedBy(userId)).toArray()))
  };
};

const deleteStudyData = async (userId) => {
  await pipelineDatabase.connect();
  await mapValues(MODELS, (model) => model.deleteMany({ userId }));
  await Quiz.deleteMany({ createdBy: userId, isPrivate: true });
  await mapValues(CONTENT, (name) => pipelineDatabase.db.collection(name).deleteMany(ownedBy(userId)));
};

module.exports = { exportStudyData, deleteStudyData };
