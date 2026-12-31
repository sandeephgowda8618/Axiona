/**
 * Puts the real book names and the video list into the database.
 *
 *   npm run catalog            show what would change
 *   npm run catalog -- --apply make the changes
 *
 * catalog/books.json: names from the reference book repository, checked against each PDF's text.
 * catalog/videos.json: titles and channels as YouTube reports them.
 * Safe to run again. It never deletes anything.
 */
const mongoose = require('mongoose');
require('../src/config/env');
const pipelineDB = require('../src/services/pipelineDatabase');
const { Video } = require('../src/models/Video');
const books = require('../catalog/books.json');
const videos = require('../catalog/videos.json');

// This download is a .rar archive, so there is no PDF to open
const UNREADABLE_BOOKS = ['book_081'];

const updateBooks = async (collection, apply) => {
  let changed = 0;
  for (const { id, summary, ...fields } of books) {
    const current = await collection.findOne({ _id: id }, { projection: { full_content: 0 } });
    if (!current) continue;
    // A new summary means the old summary and concepts described some other book
    const update = summary ? { ...fields, summary, key_concepts: [] } : fields;
    const isSame = Object.entries(update).every(([key, value]) => JSON.stringify(current[key]) === JSON.stringify(value));
    if (isSame) continue;
    changed += 1;
    if (current.title !== fields.title) console.log(`  ${id}: ${current.title} -> ${fields.title}`);
    if (apply) await collection.updateOne({ _id: id }, { $set: update });
  }
  if (apply) await collection.updateMany({ _id: { $in: UNREADABLE_BOOKS } }, { $set: { hidden: true } });
  return changed;
};

const updateVideos = async (apply) => {
  let added = 0;
  for (const { title, channel, topic, branch, youtubeId, playlistId, thumbnailUrl } of videos) {
    const key = { youtubeId: youtubeId || null, youtubePlaylistId: playlistId || null };
    if (!(await Video.exists(key))) added += 1;
    if (!apply) continue;
    const url = new URL(youtubeId ? 'https://www.youtube.com/watch' : 'https://www.youtube.com/playlist');
    if (youtubeId) url.searchParams.set('v', youtubeId);
    if (playlistId) url.searchParams.set('list', playlistId);
    await Video.updateOne(key, {
      $set: {
        title: title.slice(0, 200),
        channelName: channel.trim(),
        topicTags: [topic, branch],
        videoUrl: url.href,
        thumbnailUrl: thumbnailUrl || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
      }
    }, { upsert: true, setDefaultsOnInsert: true, runValidators: true });
  }
  return added;
};

const updateCatalog = async ({ apply }) => ({
  books: await updateBooks(pipelineDB.db.collection('reference_books'), apply),
  videos: await updateVideos(apply)
});

const main = async () => {
  const apply = process.argv.includes('--apply');
  await mongoose.connect(process.env.MONGODB_URI);
  await pipelineDB.connect();
  const result = await updateCatalog({ apply });
  console.log(`${apply ? 'Updated' : 'Would update'} ${result.books} books and ${apply ? 'added' : 'add'} ${result.videos} videos.`);
  if (!apply) console.log('Nothing was changed. Run "npm run catalog -- --apply" to make the changes.');
  await mongoose.disconnect();
  await pipelineDB.disconnect();
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { updateCatalog };
