import React, { useEffect, useRef } from 'react'
import YouTube from 'react-youtube'

interface VideoStageProps {
  title: string
  youtubeId?: string | null
  playlistId?: string | null
  /** Seconds into the video, or the lecture number for a playlist */
  start: number
  jump: { page: number; request: number } | null
  onPlace: (position: number, total: number) => void
}

/** The YouTube player, reporting where the student is about once a second */
const VideoStage: React.FC<VideoStageProps> = ({ title, youtubeId, playlistId, start, jump, onPlace }) => {
  const player = useRef<any>(null)
  const report = useRef(onPlace)
  report.current = onPlace
  // The player is rebuilt when its options change, so keep the ones it started with
  const options = useRef({
    width: '100%',
    height: '100%',
    playerVars: playlistId ? { listType: 'playlist', list: playlistId, index: Math.max(0, start - 1) } : { start: Math.floor(start) }
  })

  useEffect(() => {
    const timer = setInterval(async () => {
      const current = player.current
      if (!current?.getPlayerState) return
      try {
        if ((await current.getPlayerState()) !== 1) return // only while playing
        if (playlistId) report.current((await current.getPlaylistIndex()) + 1, (await current.getPlaylist())?.length ?? 0)
        else report.current(Math.floor(await current.getCurrentTime()), Math.floor(await current.getDuration()))
      } catch {
        // The player is being replaced; the next tick reads the new one
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [playlistId])

  useEffect(() => {
    if (!jump || !player.current) return
    if (playlistId) player.current.playVideoAt(jump.page - 1)
    else {
      player.current.seekTo(jump.page, true)
      player.current.playVideo()
    }
  }, [jump?.request])

  return (
    <YouTube
      className="ax-player"
      title={title}
      videoId={playlistId ? undefined : youtubeId ?? undefined}
      opts={options.current}
      onReady={(event: { target: unknown }) => { player.current = event.target }}
    />
  )
}

export default VideoStage
