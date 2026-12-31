import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bookmark, History, ListVideo, Play, Search, ThumbsUp } from 'lucide-react'
import { videosAPI } from '../api/studyAI'

interface Video {
  _id: string
  title: string
  channelName: string
  thumbnailUrl: string
  topicTags: string[]
  youtubePlaylistId?: string | null
}

type View = 'all' | 'saved' | 'liked' | 'history'

const VIEWS: { id: View; label: string; icon: typeof Play }[] = [
  { id: 'all', label: 'All videos', icon: Play },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'liked', label: 'Liked', icon: ThumbsUp },
  { id: 'history', label: 'History', icon: History }
]

const topicOf = (video: Video) => video.topicTags[0] || 'Other'

const TutorialHub: React.FC = () => {
  const navigate = useNavigate()
  const [videos, setVideos] = useState<Record<View, Video[]>>({ all: [], saved: [], liked: [], history: [] })
  const [view, setView] = useState<View>('all')
  const [topic, setTopic] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [all, saved, liked, history] = await Promise.all([
          videosAPI.getAllVideos(),
          videosAPI.getSavedVideos(1, 500),
          videosAPI.getLikedVideos(1, 500),
          videosAPI.getWatchHistory(1, 500)
        ])
        setVideos({ all: all.data, saved: saved.data, liked: liked.data, history: history.data })
      } catch (error) {
        console.error('Could not load the videos:', error)
        setProblem('Could not load the videos. Check that the server is running, then reload the page.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const toggle = async (video: Video, list: 'saved' | 'liked') => {
    try {
      const response = list === 'saved' ? await videosAPI.saveVideo(video._id) : await videosAPI.likeVideo(video._id)
      const isOn = list === 'saved' ? response.isSaved : response.isLiked
      setVideos(current => {
        const others = current[list].filter(item => item._id !== video._id)
        return { ...current, [list]: isOn ? [video, ...others] : others }
      })
      setProblem(null)
    } catch (error) {
      console.error(`Could not update ${list}:`, error)
      setProblem('That did not save. Please try again.')
    }
  }

  const topics = useMemo(() => [...new Set(videos.all.map(topicOf))], [videos.all])
  const savedIds = useMemo(() => new Set(videos.saved.map(video => video._id)), [videos.saved])
  const likedIds = useMemo(() => new Set(videos.liked.map(video => video._id)), [videos.liked])

  const groups = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean)
    const byTopic = new Map<string, Video[]>()
    for (const video of videos[view]) {
      const text = `${video.title} ${video.channelName} ${topicOf(video)}`.toLowerCase()
      if ((topic && topicOf(video) !== topic) || !words.every(word => text.includes(word))) continue
      byTopic.set(topicOf(video), [...(byTopic.get(topicOf(video)) || []), video])
    }
    return [...byTopic]
  }, [videos, view, topic, search])

  return (
    <div className="min-h-screen dashboard-bg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <h1 className="text-2xl font-bold text-gray-900">Tutorial Hub</h1>
        <p className="mt-1 mb-6 text-sm text-gray-600">YouTube courses and lectures, grouped by subject</p>

        <div className="flex flex-wrap items-center gap-3 mb-8">
          <div className="flex gap-1" role="group" aria-label="Which videos to show">
            {VIEWS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${view === id ? 'bg-indigo-600 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label="Subject"
            value={topic}
            onChange={event => setTopic(event.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          >
            <option value="">All subjects</option>
            {topics.map(name => <option key={name}>{name}</option>)}
          </select>
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              aria-label="Search videos"
              placeholder="Search by title, channel or subject"
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
        </div>

        {problem && <p role="alert" className="mb-6 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{problem}</p>}
        {loading && <p className="text-gray-600">Loading videos…</p>}
        {!loading && !problem && groups.length === 0 && (
          <p className="text-gray-600">{view === 'all' || search || topic ? 'No videos match.' : 'Nothing here yet.'}</p>
        )}

        {groups.map(([name, items]) => (
          <section key={name} className="mb-10">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">{name}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {items.map(video => (
                <article key={video._id} className="bg-white rounded-lg border border-gray-200 overflow-hidden flex flex-col">
                  <button type="button" onClick={() => navigate(`/video/${video._id}`)} className="text-left flex-1 group">
                    <div className="relative aspect-video bg-gray-200">
                      <img src={video.thumbnailUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
                      {video.youtubePlaylistId && (
                        <span className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/80 text-white text-xs px-2 py-1 rounded">
                          <ListVideo className="h-3 w-3" /> Playlist
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <h3 className="text-sm font-medium text-gray-900 line-clamp-2 group-hover:text-indigo-600">{video.title}</h3>
                      <p className="mt-1 text-xs text-gray-600">{video.channelName}</p>
                    </div>
                  </button>
                  <div className="flex gap-1 px-2 pb-2">
                    <button
                      type="button"
                      aria-label={`Save ${video.title}`}
                      aria-pressed={savedIds.has(video._id)}
                      onClick={() => toggle(video, 'saved')}
                      className={`p-2 rounded hover:bg-gray-100 ${savedIds.has(video._id) ? 'text-indigo-600' : 'text-gray-500'}`}
                    >
                      <Bookmark className={`h-4 w-4 ${savedIds.has(video._id) ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Like ${video.title}`}
                      aria-pressed={likedIds.has(video._id)}
                      onClick={() => toggle(video, 'liked')}
                      className={`p-2 rounded hover:bg-gray-100 ${likedIds.has(video._id) ? 'text-indigo-600' : 'text-gray-500'}`}
                    >
                      <ThumbsUp className={`h-4 w-4 ${likedIds.has(video._id) ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

export default TutorialHub
