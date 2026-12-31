interface YoutubeSource {
  youtubeId?: string | null
  youtubePlaylistId?: string | null
}

/** Address for the embedded player. A playlist starts at youtubeId when there is one. */
export const youtubeEmbedUrl = ({ youtubeId, youtubePlaylistId }: YoutubeSource, startSeconds = 0) => {
  const url = new URL(`https://www.youtube.com/embed/${youtubeId || 'videoseries'}`)
  if (youtubePlaylistId) url.searchParams.set('list', youtubePlaylistId)
  if (startSeconds > 0) url.searchParams.set('start', String(Math.floor(startSeconds)))
  return url.href
}
