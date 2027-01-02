import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { videosAPI } from '../api/studyAI'
import { Chip, Dots, Icon, SearchBox, Select } from '../components/ui'
import { StudyItem, getStudySummary, partsDone } from '../services/activity'

interface Video {
  _id: string
  title: string
  channelName: string
  thumbnailUrl: string
  topicTags: string[]
  youtubePlaylistId?: string | null
}

type View = 'all' | 'saved' | 'liked' | 'history'

const VIEWS: [View, string][] = [['all', 'All videos'], ['saved', 'Saved'], ['liked', 'Liked'], ['history', 'History']]
const FEW = 3

const topicOf = (video: Video) => video.topicTags[0] || 'Other'

const TutorialHub: React.FC = () => {
  const [videos, setVideos] = useState<Record<View, Video[]>>({ all: [], saved: [], liked: [], history: [] })
  const [view, setView] = useState<View>('all')
  const [topic, setTopic] = useState('')
  const [search, setSearch] = useState('')
  const [progress, setProgress] = useState(new Map<string, StudyItem>())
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
    getStudySummary()
      .then(({ items }) => setProgress(new Map(items.map(item => [item.id, item]))))
      .catch(error => console.warn('Could not load watching progress:', error))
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

  const showAll = !!topic || !!search || view !== 'all'

  const videoCard = (video: Video) => {
    const item = progress.get(video._id)
    const isSaved = savedIds.has(video._id)
    const isLiked = likedIds.has(video._id)
    return (
      <article key={video._id} className="ax-video">
        <Link to={`/video/${video._id}`} aria-label={`Watch ${video.title}`}>
          <img src={video.thumbnailUrl} alt="" loading="lazy" />
          {video.youtubePlaylistId && <span className="ax-tag">Playlist</span>}
        </Link>
        <div>
          <h3>{video.title}</h3>
          <p className="ax-soft">{video.channelName}</p>
        </div>
        <div className="ax-row" style={{ justifyContent: 'space-between' }}>
          <Dots done={partsDone(item)} what="watched" />
          <span>
            <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label={`Like ${video.title}`} aria-pressed={isLiked} title="Like" onClick={() => toggle(video, 'liked')}><Icon name="like" size={18} filled={isLiked} /></button>
            <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label={`Save ${video.title}`} aria-pressed={isSaved} title="Save" onClick={() => toggle(video, 'saved')}><Icon name="bookmark" size={18} filled={isSaved} /></button>
          </span>
        </div>
      </article>
    )
  }

  return (
    <>
      <div className="ax-between">
        <h1>Tutorials</h1>
        <div style={{ flex: '0 1 380px' }}>
          <SearchBox label="Search tutorials" placeholder="Search tutorials" value={search} onChange={setSearch} />
        </div>
      </div>
      <div className="ax-between" style={{ alignItems: 'flex-end' }}>
        <div className="ax-row" role="group" aria-label="Which videos to show">
          {VIEWS.map(([id, label]) => <Chip key={id} on={view === id} onClick={() => setView(id)}>{label}</Chip>)}
        </div>
        <div style={{ flex: '0 1 380px' }}>
          <Select label="Topic" value={topic} onChange={setTopic} options={[['', 'All topics'], ...topics]} />
        </div>
      </div>

      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      {loading && <p className="ax-soft">Loading videos…</p>}
      {!loading && !problem && groups.length === 0 && (
        <p className="ax-notice">{view === 'all' || search || topic ? 'No videos match.' : 'Nothing here yet.'}</p>
      )}

      {groups.map(([name, items]) => (
        <section key={name}>
          <div className="ax-between" style={{ marginBottom: 16 }}>
            <h2>{name}</h2>
            {!showAll && items.length > FEW && <button type="button" className="ax-btn" onClick={() => { setTopic(name); window.scrollTo({ top: 0 }) }}>See all {items.length}</button>}
          </div>
          <div className="ax-videos">{(showAll ? items : items.slice(0, FEW)).map(videoCard)}</div>
        </section>
      ))}
    </>
  )
}

export default TutorialHub
