import React, { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Bookmark, ExternalLink, ThumbsUp } from 'lucide-react'
import { videosAPI } from '../api/studyAI'
import { youtubeEmbedUrl } from '../services/youtube'
import FloatingWorkspaceButton from '../components/FloatingWorkspaceButton'

interface Video {
  _id: string
  title: string
  thumbnailUrl: string
  videoUrl: string
  youtubeId?: string | null
  youtubePlaylistId?: string | null
  channelName: string
  topicTags: string[]
}

const VideoPlayer: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const [video, setVideo] = useState<Video | null>(null)
  const [related, setRelated] = useState<Video[]>([])
  const [loading, setLoading] = useState(true)
  const [isLiked, setIsLiked] = useState(false)
  const [isSaved, setIsSaved] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let current = true
    setLoading(true)
    setVideo(null)
    setProblem(null)
    Promise.all([videosAPI.getVideoById(id), videosAPI.getRelatedVideos(id, 10), videosAPI.getVideoStatus(id)])
      .then(([found, others, status]) => {
        if (!current) return
        setVideo(found.data)
        setRelated(others.data)
        setIsLiked(!!status.data.isLiked)
        setIsSaved(!!status.data.isSaved)
        videosAPI.watchVideo(id).catch(error => console.warn('Could not add this video to your history:', error))
      })
      .catch(error => {
        console.error('Could not load the video:', error)
        if (current) setProblem('Could not load this video.')
      })
      .finally(() => current && setLoading(false))
    return () => {
      current = false
    }
  }, [id])

  const toggle = async (list: 'saved' | 'liked') => {
    if (!video) return
    try {
      if (list === 'saved') setIsSaved(!!(await videosAPI.saveVideo(video._id)).isSaved)
      else setIsLiked(!!(await videosAPI.likeVideo(video._id)).isLiked)
      setProblem(null)
    } catch (error) {
      console.error(`Could not update ${list}:`, error)
      setProblem('That did not save. Please try again.')
    }
  }

  const buttonStyle = (isOn: boolean) =>
    `flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${isOn ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`

  return (
    <div className="min-h-screen dashboard-bg">
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Link to="/tutorial-hub" className="inline-flex items-center gap-2 mb-4 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" /> Tutorial Hub
        </Link>
        {loading && <p className="text-gray-600">Loading video…</p>}
        {problem && <p role="alert" className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{problem}</p>}

        {video && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 overflow-hidden self-start">
              <iframe
                src={youtubeEmbedUrl(video)}
                title={video.title}
                className="w-full aspect-video bg-black"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
              <div className="p-5">
                <h1 className="text-xl font-bold text-gray-900">{video.title}</h1>
                <p className="mt-1 text-sm text-gray-600">{video.channelName} · {video.topicTags[0]}</p>
                {video.youtubePlaylistId && (
                  <p className="mt-2 text-sm text-gray-600">This is a playlist. Use the list button in the player to pick a lecture.</p>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" aria-pressed={isSaved} onClick={() => toggle('saved')} className={buttonStyle(isSaved)}>
                    <Bookmark className="h-4 w-4" /> {isSaved ? 'Saved' : 'Save'}
                  </button>
                  <button type="button" aria-pressed={isLiked} onClick={() => toggle('liked')} className={buttonStyle(isLiked)}>
                    <ThumbsUp className="h-4 w-4" /> {isLiked ? 'Liked' : 'Like'}
                  </button>
                  <a href={video.videoUrl} target="_blank" rel="noreferrer" className={buttonStyle(false)}>
                    <ExternalLink className="h-4 w-4" /> Open on YouTube
                  </a>
                </div>
              </div>
            </div>

            <aside>
              <h2 className="font-semibold text-gray-900 mb-3">More on {video.topicTags[0]}</h2>
              {related.length === 0 && <p className="text-sm text-gray-600">No other videos for this subject.</p>}
              <div className="space-y-2">
                {related.map(item => (
                  <Link key={item._id} to={`/video/${item._id}`} className="flex gap-3 p-2 rounded-lg hover:bg-white">
                    <img src={item.thumbnailUrl} alt="" className="w-28 aspect-video object-cover rounded bg-gray-200" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 line-clamp-2">{item.title}</p>
                      <p className="text-xs text-gray-600">{item.channelName}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </aside>
          </div>
        )}
      </div>

      {video && (
        <FloatingWorkspaceButton
          content={{ id: video._id, title: video.title, type: 'video', url: video.videoUrl, videoData: video }}
        />
      )}
    </div>
  )
}

export default VideoPlayer
