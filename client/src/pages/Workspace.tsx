import React, { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { videosAPI } from '../api/studyAI'
import PdfReader from '../components/PdfReader'
import TutorChat from '../components/TutorChat'
import { Icon, Toast } from '../components/ui'
import VideoStage from '../components/VideoStage'
import { useAuth } from '../contexts/AuthContext'
import { StudyItem, StudyKind, getStudySummary, placeName, useStudyTracker } from '../services/activity'
import { downloadFile, fileUrl, getSavedFiles, saveFile, unsaveFile } from '../services/files'
import { Note, notesAPI } from '../services/notes'
import { TutorSource } from '../services/tutor'
import { useOpenItem } from './HomePage'

interface OpenContent {
  id: string
  kind: StudyKind
  title: string
  position: number
  fileId?: string
  video?: Video
}

interface Video {
  _id: string
  title: string
  channelName: string
  thumbnailUrl: string
  videoUrl: string
  youtubeId?: string | null
  youtubePlaylistId?: string | null
  topicTags: string[]
}

// The open document survives a page refresh, for this browser tab only
const OPEN_KEY = 'axionaWorkspace'

/** A PDF chosen on another page, or the one that was open before a refresh */
const readOpened = (): OpenContent | null => {
  try {
    const chosen = JSON.parse(localStorage.getItem('workspaceActiveContent') || 'null')
    if (!chosen) return JSON.parse(sessionStorage.getItem(OPEN_KEY) || 'null')
    const fileId = chosen.pdfData?.gridFSFileId ?? chosen.url?.match(/files\/(\w+)/)?.[1]
    if (!chosen.id || !fileId) return null
    return { id: chosen.id, kind: chosen.type === 'book' ? 'book' : 'material', title: chosen.title, fileId, position: chosen.currentPage || 1 }
  } catch (error) {
    console.warn('Could not read the open document:', error)
    return null
  }
}

const Notes: React.FC<{ content: OpenContent; position: number; onJump: (position: number) => void }> = ({ content, position, onJump }) => {
  const { user } = useAuth()
  const [notes, setNotes] = useState<Note[]>([])
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!user) return
    let current = true
    setNotes([])
    setStatus('')
    notesAPI.about(user.id, content.kind, content.id)
      .then(found => current && setNotes(found.sort((a, b) => (a.pageNumber ?? 0) - (b.pageNumber ?? 0))))
      .catch(error => {
        console.error('Could not load notes:', error)
        if (current) setStatus('Your notes did not load')
      })
    return () => { current = false }
  }, [content.id, user?.id])

  const add = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!user || !draft.trim() || saving) return
    setSaving(true)
    try {
      const note = await notesAPI.add(user.id, {
        title: content.title, content: draft, context: 'workspace', referenceId: content.id, referenceType: content.kind,
        referenceTitle: content.title, pageNumber: position, tags: content.video ? content.video.topicTags.slice(0, 1) : content.title.split(' - ').slice(0, content.kind === 'material' ? 1 : 0)
      })
      setNotes(current => [...current, note].sort((a, b) => (a.pageNumber ?? 0) - (b.pageNumber ?? 0)))
      setDraft('')
      setStatus('Saved just now')
    } catch (error) {
      console.error('Could not save the note:', error)
      setStatus('That note did not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const place = placeName(content.kind, position)
  return (
    <section>
      <div className="ax-between"><h2 style={{ fontSize: 26 }}>Your notes</h2><span role="status" className="ax-soft">{status}</span></div>
      <ul className="ax-notes">
        {notes.map(note => (
          <li key={note._id}>
            {note.pageNumber !== null && <button type="button" onClick={() => onJump(note.pageNumber!)}>{placeName(content.kind, note.pageNumber)}</button>}
            <p>{note.content}</p>
          </li>
        ))}
      </ul>
      <form className="ax-ask-row" onSubmit={add}>
        <input className="ax-input" value={draft} onChange={event => setDraft(event.target.value)} aria-label={`Note at ${place}`} placeholder={`Write a note at ${place}`} />
        <button type="submit" className="ax-btn" disabled={!draft.trim() || saving}>Add note</button>
      </form>
    </section>
  )
}

const Recent: React.FC = () => {
  const [items, setItems] = useState<StudyItem[] | null>(null)
  const open = useOpenItem()
  useEffect(() => {
    getStudySummary().then(summary => setItems(summary.items.slice(0, 6))).catch(() => setItems([]))
  }, [])
  return (
    <>
      <h1>Workspace</h1>
      <section className="ax-panel ax-pickup">
        <div><h2>Open something to study</h2><p>Read a PDF or watch a video here, with your notes and the tutor beside it.</p></div>
        <div className="ax-row">
          <Link to="/study-materials" className="ax-btn ax-btn-main">Study materials</Link>
          <Link to="/library" className="ax-btn">Reference books</Link>
          <Link to="/tutorial-hub" className="ax-btn">Tutorials</Link>
        </div>
      </section>
      {!!items?.length && (
        <section>
          <h2 style={{ marginBottom: 16 }}>Recently opened</h2>
          <div className="ax-list">
            {items.map(item => (
              <div key={item.id} className="ax-between" style={{ padding: '18px 0' }}>
                <div><h3>{item.title}</h3><span className="ax-soft">Stopped at {placeName(item.kind, item.position)}</span></div>
                <button type="button" className="ax-btn" onClick={() => { open(item); window.dispatchEvent(new Event('axiona:opened')) }}>Continue</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

const Workspace: React.FC = () => {
  const { id: videoId } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [content, setContent] = useState<OpenContent | null>(() => (videoId ? null : readOpened()))
  const [position, setPosition] = useState(content?.position ?? 1)
  const [total, setTotal] = useState(0)
  const [jump, setJump] = useState<{ page: number; request: number } | null>(null)
  const [selection, setSelection] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)
  const [related, setRelated] = useState<Video[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const show = (next: OpenContent) => {
    setContent(next)
    setPosition(next.position)
    setTotal(0)
    setJump(null)
    setSelection(null)
    if (!next.video) sessionStorage.setItem(OPEN_KEY, JSON.stringify(next))
  }

  useEffect(() => {
    if (videoId) return
    const pickUp = () => {
      const opened = readOpened()
      localStorage.removeItem('workspaceActiveContent')
      if (opened) show(opened)
    }
    pickUp()
    window.addEventListener('axiona:opened', pickUp)
    return () => window.removeEventListener('axiona:opened', pickUp)
  }, [videoId])

  useEffect(() => {
    if (!videoId) return
    let current = true
    setContent(null)
    setProblem(null)
    Promise.all([
      videosAPI.getVideoById(videoId),
      videosAPI.getRelatedVideos(videoId, 4),
      videosAPI.getVideoStatus(videoId),
      getStudySummary().catch(() => null)
    ]).then(([found, others, status, summary]) => {
      if (!current) return
      const video: Video = found.data
      const kind = video.youtubePlaylistId ? 'playlist' : 'video'
      const before = summary?.items.find(item => item.id === video._id)?.position ?? 0
      show({ id: video._id, kind, title: video.title, video, position: Math.max(before, kind === 'playlist' ? 1 : 0) })
      setRelated(others.data)
      setIsSaved(!!status.data.isSaved)
      videosAPI.watchVideo(videoId).catch(error => console.warn('Could not add this video to your history:', error))
    }).catch(error => {
      console.error('Could not load the video:', error)
      if (current) setProblem('Could not load this video.')
    })
    return () => { current = false }
  }, [videoId])

  useEffect(() => {
    if (!user || !content || content.video) return
    getSavedFiles(user.id).then(files => setIsSaved(files.some(file => file.materialId === content.id))).catch(() => undefined)
  }, [content?.id, user?.id])

  useStudyTracker(content && { id: content.id, kind: content.kind, title: content.title, fileId: content.fileId, position, total })

  if (problem) return <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>
  if (!content) return videoId ? <p className="ax-soft">Loading video…</p> : <Recent />

  const jumpTo = (page: number) => setJump({ page, request: Date.now() })

  const turnTo = (page: number) => {
    setPosition(page)
    sessionStorage.setItem(OPEN_KEY, JSON.stringify({ ...content, position: page }))
  }

  // Tutor sources can be in another PDF of the same course
  const openSource = (source: TutorSource) => {
    if (!source.pdfId || !source.fileId || source.pdfId === content.id) return jumpTo(source.page)
    show({ id: source.pdfId, kind: 'material', title: source.title || 'PDF', fileId: source.fileId, position: source.page })
  }

  const toggleSaved = async () => {
    if (!user) return
    try {
      if (content.video) setIsSaved(!!(await videosAPI.saveVideo(content.id)).isSaved)
      else {
        if (isSaved) await unsaveFile(user.id, content.id)
        else await saveFile(user.id, { id: content.id, kind: content.kind as 'material' | 'book', title: content.title, fileId: content.fileId!, pages: total, subject: content.kind === 'material' ? content.title.split(' - ')[0] : undefined })
        setIsSaved(!isSaved)
      }
    } catch {
      setMessage('That did not save. Please try again.')
    }
  }

  const download = () => {
    setMessage('Downloading…')
    downloadFile(content.fileId!, content.title).then(() => setMessage('Downloaded')).catch(() => setMessage('That download failed. Please try again.'))
  }

  return (
    <div className="ax-work">
      <div className="ax-between">
        <div style={{ flex: '1 1 420px' }}>
          <h1>{content.title}</h1>
          <p className="ax-soft">{content.video ? content.video.channelName : total ? `Page ${position} of ${total}` : `Page ${position}`}</p>
        </div>
        <div className="ax-row">
          {content.video
            ? <a className="ax-btn" href={content.video.videoUrl} target="_blank" rel="noreferrer"><Icon name="share" size={18} />Open on YouTube</a>
            : <Link to="/quiz/new" state={{ pdfId: content.id, title: content.title, page: position, pages: total }} className="ax-btn"><Icon name="quiz" size={18} />Quiz me</Link>}
          {!content.video && <button type="button" className="ax-btn" onClick={download}><Icon name="download" size={18} />Download</button>}
          <button type="button" className="ax-btn" aria-pressed={isSaved} onClick={toggleSaved}>
            <Icon name={isSaved ? 'check' : 'plus'} size={18} />{content.video ? (isSaved ? 'Saved' : 'Save video') : isSaved ? 'In My Rack' : 'Add to Rack'}
          </button>
        </div>
      </div>
      <div className="ax-desk">
        <div className="ax-desk-main">
          <div className={content.video ? 'ax-stage' : 'ax-reader'}>
            {content.video
              ? <VideoStage key={content.id} title={content.title} youtubeId={content.video.youtubeId} playlistId={content.video.youtubePlaylistId} start={content.position} jump={jump}
                  onPlace={(place, length) => { setPosition(place); setTotal(length) }} />
              : <PdfReader key={content.id} url={fileUrl(content.fileId!)} startPage={content.position} jump={jump} onPage={turnTo} onTotal={setTotal} onAsk={setSelection} />}
          </div>
          <Notes content={content} position={position} onJump={jumpTo} />
          {related.length > 0 && content.video && (
            <section>
              <h2 style={{ fontSize: 26, marginBottom: 16 }}>More on {content.video.topicTags[0]}</h2>
              <div className="ax-videos">
                {related.map(video => (
                  <article key={video._id} className="ax-video">
                    <Link to={`/video/${video._id}`} aria-label={`Watch ${video.title}`}><img src={video.thumbnailUrl} alt="" loading="lazy" /></Link>
                    <div><h3>{video.title}</h3><p className="ax-soft">{video.channelName}</p></div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
        <section className="ax-panel ax-desk-side">
          <h2 style={{ fontSize: 26 }}>{content.video ? 'Ask the tutor' : content.kind === 'book' ? 'Ask about this book' : 'Ask about this lecture'}</h2>
          <TutorChat
            pdfId={content.video ? null : content.id}
            currentPage={content.video ? 1 : position}
            selection={selection}
            onClearSelection={() => setSelection(null)}
            onOpenSource={openSource}
            intro={content.video ? 'Ask a question about the topic. I cannot watch the video, so I answer from general knowledge here. Open a lecture PDF to get answers with page links.' : undefined}
          />
        </section>
      </div>
      <Toast text={message} onDone={() => setMessage(null)} />
    </div>
  )
}

export default Workspace
