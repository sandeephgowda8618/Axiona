const { AppError } = require('../middleware/errorHandler');

/** The playlist or video a YouTube link points to. Only the ids are kept, so no other site is ever requested. */
const readLink = (link) => {
  let url;
  try {
    url = new URL(link);
  } catch {
    throw new AppError('Paste a full YouTube link', 400);
  }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const playlistId = url.searchParams.get('list');
  const videoId = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v');
  const isYouTube = host === 'youtube.com' || host === 'youtu.be';
  if (isYouTube && /^PL[\w-]{10,60}$/.test(playlistId || '')) return { playlistId };
  if (isYouTube && /^[\w-]{11}$/.test(videoId || '')) return { videoId };
  throw new AppError('This is not a link to a YouTube playlist or video', 400);
};

/** Title, channel and picture from YouTube's free public endpoint. Private and deleted ones are refused. */
const describeLink = async ({ playlistId, videoId }) => {
  const page = playlistId ? `https://www.youtube.com/playlist?list=${playlistId}` : `https://www.youtube.com/watch?v=${videoId}`;
  const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, { signal: AbortSignal.timeout(10000) })
    .catch(() => { throw new AppError('YouTube did not answer. Please try again.', 502); });
  if (!response.ok) throw new AppError('YouTube cannot show this. It may be private or deleted.', 400);
  const { title, author_name: channelName, thumbnail_url: thumbnail = '' } = await response.json();
  const youtubeId = videoId || thumbnail.match(/\/vi\/([\w-]{11})\//)?.[1];
  if (!youtubeId) throw new AppError('This playlist has no videos', 400);
  return { kind: playlistId ? 'playlist' : 'video', title, channelName, youtubeId, thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` };
};

module.exports = { readLink, describeLink };
