const { Router } = require('express');
const multer = require('multer');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { randomUUID } = require('crypto');
const { ObjectId } = require('mongodb');
const { protect, adminOnly, isAdminEmail } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { User } = require('../models/User');
const { Video } = require('../models/Video');
const { StudyDay, StudyItem } = require('../models/StudyActivity');
const { deleteStudyData } = require('../services/accountData');
const { readLink, describeLink } = require('../services/youtube');
const pipelineDatabase = require('../services/pipelineDatabase');

const router = Router();
router.use(protect, adminOnly);

const PER_PAGE = 20;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024, files: 1 } });

const collection = async (name) => {
  await pipelineDatabase.connect();
  return pipelineDatabase.db.collection(name);
};
const route = (work) => async (req, res, next) => {
  try {
    res.json({ success: true, data: await work(req) });
  } catch (error) {
    next(error);
  }
};
const text = (value, label, longest = 200) => {
  if (typeof value !== 'string' || !value.trim() || value.length > longest) throw new AppError(`${label} is required`, 400);
  return value.trim();
};
const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Every lecture, book and video, hidden ones included, in one shape. */
const allContent = async () => {
  const [materials, books, videos] = await Promise.all([
    (await collection('pes_materials')).find({ gridfs_id: { $nin: [null, ''] } }, { projection: { title: 1, subject: 1, semester: 1, pages: 1, hidden: 1, created_at: 1 } }).toArray(),
    (await collection('reference_books')).find({ gridfs_id: { $nin: [null, ''] } }, { projection: { title: 1, subject: 1, pages: 1, hidden: 1, created_at: 1 } }).toArray(),
    Video.find().select('title topicTags youtubePlaylistId hidden uploadedAt').lean()
  ]);
  const file = (kind) => ({ _id, title, subject, semester, pages, hidden, created_at: added }) =>
    ({ id: String(_id), kind, title, topic: subject, semester, pages, hidden: !!hidden, added: added ? new Date(added) : null });
  return [
    ...materials.map(file('material')),
    ...books.map(file('book')),
    ...videos.map(({ _id, title, topicTags, youtubePlaylistId, hidden, uploadedAt }) =>
      ({ id: String(_id), kind: youtubePlaylistId ? 'playlist' : 'video', title, topic: topicTags?.[0], hidden: !!hidden, added: uploadedAt }))
  ];
};

router.get('/analytics', route(async (req) => {
  const days = [1, 7, 30].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
  const dates = Array.from({ length: days }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (days - 1 - index));
    return date;
  });
  const since = dates[0];
  const notes = await collection('notes');
  const saved = await collection('saved_materials');
  const [content, users, newUsers, noteCount, newNotes, active, studied, mostSaved, writers] = await Promise.all([
    allContent(),
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: since } }),
    notes.countDocuments(),
    notes.countDocuments({ createdAt: { $gte: since.toISOString() } }),
    StudyDay.distinct('userId', { day: { $gte: localDay(since) }, seconds: { $gt: 0 } }),
    StudyItem.aggregate([
      { $match: { updatedAt: { $gte: since } } },
      { $group: { _id: '$itemId', title: { $first: '$title' }, value: { $sum: 1 } } },
      { $sort: { value: -1, title: 1 } }, { $limit: 5 }
    ]),
    saved.aggregate([
      { $group: { _id: '$materialId', title: { $first: '$title' }, value: { $sum: 1 } } },
      { $sort: { value: -1, title: 1 } }, { $limit: 5 }
    ]).toArray(),
    notes.aggregate([{ $group: { _id: '$userId', notes: { $sum: 1 } } }, { $sort: { notes: -1 } }, { $limit: 20 }]).toArray()
  ]);
  const people = new Map((await User.find({ _id: { $in: writers.map(({ _id }) => _id) } }).select('fullName').lean()).map((user) => [user._id, user.fullName]));
  const listed = content.filter((item) => !item.hidden);
  const addedOn = listed.reduce((counts, { added }) => {
    if (added) counts.set(localDay(new Date(added)), (counts.get(localDay(new Date(added))) || 0) + 1);
    return counts;
  }, new Map());
  const ranked = (rows) => rows.map(({ title, value }) => ({ title, value }));
  return {
    totals: { users, newUsers, content: listed.length, notes: noteCount, newNotes, active: active.length },
    added: dates.map((date) => ({ day: localDay(date), value: addedOn.get(localDay(date)) || 0 })),
    library: [['Lectures', 'material'], ['Books', 'book'], ['Playlists', 'playlist'], ['Videos', 'video']]
      .map(([title, kind]) => ({ title, value: listed.filter((item) => item.kind === kind).length })),
    studied: ranked(studied),
    saved: ranked(mostSaved),
    writers: writers.filter(({ _id }) => people.has(_id)).slice(0, 5).map(({ _id, notes: value }) => ({ title: people.get(_id), value }))
  };
}));

router.get('/content', route(async (req) => {
  const { kind = '', topic = '', status = '', search = '' } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const words = String(search).toLowerCase().split(/\s+/).filter(Boolean);
  const content = await allContent();
  const found = content
    .filter((item) => (!kind || item.kind === kind || (kind === 'video' && item.kind === 'playlist')) && (!topic || item.topic === topic) &&
      (!status || item.hidden === (status === 'hidden')) && words.every((word) => `${item.title} ${item.topic}`.toLowerCase().includes(word)))
    .sort((a, b) => new Date(b.added || 0) - new Date(a.added || 0) || a.title.localeCompare(b.title, 'en', { numeric: true }));
  return {
    items: found.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    total: found.length,
    pages: Math.ceil(found.length / PER_PAGE),
    topics: [...new Set(content.map((item) => item.topic).filter(Boolean))].sort()
  };
}));

// Hiding keeps the file, so it can always be shown again
router.patch('/content', route(async (req) => {
  const { items, hidden } = req.body;
  if (typeof hidden !== 'boolean' || !Array.isArray(items) || items.length > 200 || items.some((item) => typeof item?.id !== 'string')) {
    throw new AppError('Choose items to hide or show', 400);
  }
  const idsOf = (...kinds) => items.filter((item) => kinds.includes(item.kind)).map((item) => item.id);
  const anyId = (ids) => ({ _id: { $in: ids.flatMap((id) => (ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id])) } });
  await Promise.all([
    (await collection('pes_materials')).updateMany(anyId(idsOf('material')), { $set: { hidden } }),
    (await collection('reference_books')).updateMany(anyId(idsOf('book')), { $set: { hidden } }),
    Video.updateMany({ _id: { $in: idsOf('video', 'playlist').filter((id) => ObjectId.isValid(id)) } }, { $set: { hidden } })
  ]);
  return { changed: items.length };
}));

router.post('/pdfs', upload.single('pdf'), route(async (req) => {
  if (!req.file || req.file.buffer.subarray(0, 5).toString() !== '%PDF-') throw new AppError('Choose a PDF file', 400);
  const title = text(req.body.title, 'A title');
  const subject = text(req.body.subject, 'A subject');
  const semester = Number(req.body.semester);
  const unit = req.body.unit ? Number(req.body.unit) : null;
  const pages = Number(req.body.pages);
  if (!(semester >= 1 && semester <= 8) || (unit !== null && !(unit >= 1 && unit <= 10)) || !(Number.isInteger(pages) && pages > 0)) {
    throw new AppError('Choose a semester and a unit', 400);
  }
  const materials = await collection('pes_materials');
  const sameFile = await pipelineDatabase.db.collection('fs.files').find({ length: req.file.size }).project({ _id: 1 }).toArray();
  const copy = await materials.findOne({ gridfs_id: { $in: sameFile.flatMap(({ _id }) => [_id, String(_id)]) }, hidden: { $ne: true } });
  if (copy) throw new AppError(`This file is already here as “${copy.title}”`, 409);

  const stored = pipelineDatabase.gridFSBucket.openUploadStream(req.file.originalname, { contentType: 'application/pdf' });
  await pipeline(Readable.from([req.file.buffer]), stored);
  const material = {
    _id: `upload_${randomUUID()}`, title: `${subject} - ${unit ? `Unit ${unit}: ` : ''}${title}`, subject, semester, unit, pages,
    fileName: req.file.originalname, content_type: 'pes_material', source: 'admin_upload', uploaded_by: req.user.userId,
    gridfs_id: String(stored.id), has_pdf: true, created_at: new Date().toISOString()
  };
  await materials.insertOne(material);
  return { id: material._id, title: material.title };
}));

router.get('/videos/check', route((req) => describeLink(readLink(req.query.link))));

router.post('/videos', route(async (req) => {
  const link = readLink(req.body.link);
  const topic = text(req.body.topic, 'A topic', 100);
  const same = await Video.findOne(link.playlistId ? { youtubePlaylistId: link.playlistId } : { youtubeId: link.videoId, youtubePlaylistId: null });
  if (same) throw new AppError(`This is already here as “${same.title}”`, 409);
  const { title, channelName, thumbnailUrl, youtubeId } = await describeLink(link);
  const video = await Video.create({
    title: title.slice(0, 200), channelName: channelName.slice(0, 100), thumbnailUrl, youtubeId, youtubePlaylistId: link.playlistId,
    videoUrl: `https://www.youtube.com/watch?v=${youtubeId}${link.playlistId ? `&list=${link.playlistId}` : ''}`,
    topicTags: [topic], description: String(req.body.description || '').slice(0, 2000)
  });
  return { id: video._id, title: video.title };
}));

router.get('/users', route(async (req) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const { status = '', search = '' } = req.query;
  const pattern = new RegExp(escaped(String(search).trim()), 'i');
  const query = {
    ...(String(search).trim() && { $or: [{ fullName: pattern }, { email: pattern }] }),
    ...(status === 'banned' && { banned: true }),
    ...(status === 'active' && { banned: { $ne: true } }),
    ...(status === 'recent' && { createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } })
  };
  const [found, total] = await Promise.all([
    User.find(query).select('fullName email createdAt banned').sort({ createdAt: -1 }).skip((page - 1) * PER_PAGE).limit(PER_PAGE).lean(),
    User.countDocuments(query)
  ]);
  const ids = found.map(({ _id }) => _id);
  const [notes, seen] = await Promise.all([
    (await collection('notes')).aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', value: { $sum: 1 } } }]).toArray(),
    StudyDay.aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', value: { $max: '$day' } } }])
  ]);
  const valueOf = (rows, id) => rows.find((row) => row._id === id)?.value;
  return {
    users: found.map((user) => ({
      id: user._id, fullName: user.fullName, email: user.email, joined: user.createdAt, banned: !!user.banned, isAdmin: isAdminEmail(user.email),
      notes: valueOf(notes, user._id) || 0, lastStudied: valueOf(seen, user._id) || null
    })),
    total,
    pages: Math.ceil(total / PER_PAGE)
  };
}));

const otherUser = async (req) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404);
  if (isAdminEmail(user.email)) throw new AppError('Admin accounts cannot be banned or deleted here', 400);
  return user;
};

router.patch('/users/:id', route(async (req) => {
  if (typeof req.body.banned !== 'boolean') throw new AppError('Choose to ban or unban', 400);
  const user = await otherUser(req);
  await User.updateOne({ _id: user._id }, { $set: { banned: req.body.banned } });
  return { id: user._id, banned: req.body.banned };
}));

router.delete('/users/:id', route(async (req) => {
  const user = await otherUser(req);
  await deleteStudyData(String(user._id));
  await User.deleteOne({ _id: user._id });
  return { id: user._id };
}));

module.exports = router;
