import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Chip, Icon, Pager, SearchBox, Toast } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { StudyKind, localDay, placeName } from '../services/activity'
import { SavedFile, downloadFile, getSavedFiles, prepareWorkspace, saveBlob, unsaveFile } from '../services/files'
import { Note, notesAPI } from '../services/notes'

const PER_PAGE = 6
const KINDS: string[] = ['material', 'book', 'video', 'playlist']

const subjectOf = (note: Note) => note.tags[0] || 'General'
const dateOf = (note: Note) => new Date(note.createdAt).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })

const asText = (note: Note) => [
  note.title,
  [subjectOf(note), dateOf(note), note.pageNumber !== null && KINDS.includes(note.referenceType ?? '') && placeName(note.referenceType as StudyKind, note.pageNumber)].filter(Boolean).join(', '),
  '',
  note.content
].join('\n')

const saveNotes = (notes: Note[], name: string) => saveBlob(new Blob([notes.map(asText).join('\n\n----------\n\n')], { type: 'text/plain' }), `${name}.txt`)

const NoteEditor: React.FC<{ note?: Note; onSave: (title: string, content: string) => Promise<void>; onCancel: () => void }> = ({ note, onSave, onCancel }) => {
  const [title, setTitle] = useState(note?.title ?? '')
  const [content, setContent] = useState(note?.content ?? '')
  const [saving, setSaving] = useState(false)
  return (
    <form className="ax-note-form" onSubmit={async event => { event.preventDefault(); setSaving(true); await onSave(title, content); setSaving(false) }}>
      <div className="ax-field"><label htmlFor="note-title">Title</label><input id="note-title" className="ax-input" required maxLength={200} value={title} onChange={event => setTitle(event.target.value)} /></div>
      <div className="ax-field"><label htmlFor="note-content">Note</label><textarea id="note-content" className="ax-input" required rows={12} value={content} onChange={event => setContent(event.target.value)} /></div>
      <div className="ax-row">
        <button type="submit" className="ax-btn ax-btn-main" disabled={saving || !title.trim() || !content.trim()}>Save note</button>
        <button type="button" className="ax-btn" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

const MyRack: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [files, setFiles] = useState<SavedFile[]>([])
  const [showFiles, setShowFiles] = useState(false)
  const [subject, setSubject] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [editing, setEditing] = useState<'new' | 'open' | null>(null)
  const [ticked, setTicked] = useState(new Set<string>())
  const [message, setMessage] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    Promise.all([notesAPI.all(user.id), getSavedFiles(user.id)])
      .then(([foundNotes, foundFiles]) => { setNotes(foundNotes); setFiles(foundFiles) })
      .catch(error => {
        console.error('Could not load the rack:', error)
        setProblem('Could not load your rack. Check that the server is running, then reload the page.')
      })
  }, [user?.id])

  const subjects = useMemo(() => [...new Set((notes ?? []).map(subjectOf))].sort(), [notes])
  if (!user) return null

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (notes ?? []).filter(note => (!subject || subjectOf(note) === subject) && words.every(word => `${note.title} ${note.content}`.toLowerCase().includes(word)))
  const onPage = shown.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const open = shown.find(note => note._id === openId) ?? onPage[0]
  const chosen = (notes ?? []).filter(note => ticked.has(note._id))

  const attempt = async (work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      console.error('Rack change failed:', error)
      setMessage('That did not save. Please try again.')
    }
  }

  const save = (title: string, content: string) => attempt(async () => {
    if (editing === 'new') {
      const note = await notesAPI.add(user.id, { title, content, tags: subject && subject !== 'General' ? [subject] : [] })
      setNotes(current => [note, ...(current ?? [])])
      setOpenId(note._id)
      setPage(1)
      setSearch('')
    } else if (open) {
      const note = await notesAPI.update(user.id, open._id, { title, content })
      setNotes(current => (current ?? []).map(item => (item._id === note._id ? note : item)))
    }
    setEditing(null)
  })

  const remove = (note: Note) => window.confirm(`Delete “${note.title}”?`) && attempt(async () => {
    await notesAPI.remove(user.id, note._id)
    setNotes(current => (current ?? []).filter(item => item._id !== note._id))
    setTicked(current => new Set([...current].filter(id => id !== note._id)))
    setOpenId(null)
    setMessage('Note deleted')
  })

  const goBack = async (note: Note) => {
    if (note.referenceType === 'video' || note.referenceType === 'playlist') return navigate(`/video/${note.referenceId}`)
    const file = files.find(item => item.materialId === note.referenceId)
    if (file?.gridFSFileId) return openFile(file, note.pageNumber ?? 1)
    navigate(`${note.referenceType === 'book' ? '/library' : '/study-materials'}?q=${encodeURIComponent(note.referenceTitle?.replace(/^.*? - /, '') ?? '')}`)
  }

  const openFile = (file: SavedFile, at = 1) => {
    prepareWorkspace({ id: file.materialId, title: file.title, fileId: file.gridFSFileId!, kind: file.materialType === 'reference_book' ? 'book' : 'material', pages: file.pages }, at)
    navigate('/workspace')
  }

  const removeFile = (file: SavedFile) => attempt(async () => {
    await unsaveFile(user.id, file.materialId)
    setFiles(current => current.filter(item => item.materialId !== file.materialId))
    setMessage('Removed from My Rack')
  })

  return (
    <>
      <div className="ax-between">
        <h1>My Rack</h1>
        <div className="ax-row">
          <button type="button" className="ax-btn" disabled={!notes?.length} onClick={() => saveNotes(chosen.length ? chosen : notes ?? [], `axiona-notes-${localDay()}`)}>
            <Icon name="download" size={18} />{chosen.length ? `Export ${chosen.length} as TXT` : 'Export all as TXT'}
          </button>
          <button type="button" className="ax-btn ax-btn-main" onClick={() => { setShowFiles(false); setEditing('new') }}><Icon name="plus" size={18} />New note</button>
        </div>
      </div>
      <div className="ax-row" role="group" aria-label="What to show">
        <Chip on={!showFiles && !subject} onClick={() => { setShowFiles(false); setSubject(''); setPage(1) }}>All notes</Chip>
        {subjects.length > 1 && subjects.map(name => <Chip key={name} on={!showFiles && subject === name} onClick={() => { setShowFiles(false); setSubject(name); setPage(1) }}>{name}</Chip>)}
        <Chip on={showFiles} onClick={() => setShowFiles(true)}>Saved files ({files.length})</Chip>
      </div>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      {!notes && !problem && <p className="ax-soft">Loading your rack…</p>}

      {notes && showFiles && (files.length === 0
        ? <p className="ax-notice">No saved files yet. Use the + button on any lecture or book.</p>
        : (
          <div className="ax-cards">
            {files.map(file => (
              <article key={file.materialId} className="ax-card">
                <div><h3>{file.title}</h3><span className="ax-soft">{[file.materialType === 'reference_book' ? 'Book' : file.subject, file.pages ? `${file.pages} ${file.pages === 1 ? 'page' : 'pages'}` : ''].filter(Boolean).join(', ')}</span></div>
                <div className="ax-row">
                  <button type="button" className="ax-btn" disabled={!file.gridFSFileId} onClick={() => openFile(file)}>Open</button>
                  <button type="button" className="ax-btn ax-btn-square" disabled={!file.gridFSFileId} aria-label={`Download ${file.title}`} title="Download" onClick={() => attempt(() => downloadFile(file.gridFSFileId!, file.title))}><Icon name="download" size={18} /></button>
                  <button type="button" className="ax-btn ax-btn-square" aria-label={`Remove ${file.title}`} title="Remove from My Rack" onClick={() => removeFile(file)}><Icon name="close" size={18} /></button>
                </div>
              </article>
            ))}
          </div>
        ))}

      {notes && !showFiles && (
        <div className="ax-rack">
          <div className="ax-rack-list">
            <SearchBox label="Search notes" placeholder={`Search ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`} value={search} onChange={value => { setSearch(value); setPage(1) }} />
            {shown.length === 0 && <p className="ax-notice">{notes.length ? 'No notes match.' : 'No notes yet. Write one here, or beside a lecture in the Workspace.'}</p>}
            {onPage.map(note => (
              <div key={note._id} className={`ax-rack-item ${note === open && editing !== 'new' ? 'on' : ''}`}>
                <input type="checkbox" checked={ticked.has(note._id)} aria-label={`Select ${note.title}`} onChange={() => setTicked(current => {
                  const next = new Set(current)
                  if (!next.delete(note._id)) next.add(note._id)
                  return next
                })} />
                <button type="button" onClick={() => { setOpenId(note._id); setEditing(null) }}>
                  <strong>{note.title}</strong>
                  <span className="ax-soft">{note.content}</span>
                  <small><b>{subjectOf(note)}</b><span className="ax-soft">{dateOf(note)}</span></small>
                </button>
              </div>
            ))}
            {shown.length > PER_PAGE && (
              <div className="ax-between">
                <span className="ax-soft">{(page - 1) * PER_PAGE + 1} to {Math.min(page * PER_PAGE, shown.length)} of {shown.length}</span>
                <Pager page={page} pages={Math.ceil(shown.length / PER_PAGE)} onChange={setPage} />
              </div>
            )}
          </div>
          {(open || editing === 'new') && (
            <article className="ax-box ax-rack-note">
              {editing ? <NoteEditor key={editing === 'new' ? 'new' : open._id} note={editing === 'open' ? open : undefined} onSave={save} onCancel={() => setEditing(null)} /> : (
                <>
                  <div className="ax-between">
                    <span className="ax-tag">{subjectOf(open)}</span>
                    <span>
                      <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label="Edit note" title="Edit" onClick={() => setEditing('open')}><Icon name="edit" size={18} /></button>
                      <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label="Download note" title="Download" onClick={() => saveNotes([open], open.title.replace(/[/\\:*?"<>|]+/g, ' ').slice(0, 80))}><Icon name="download" size={18} /></button>
                      <button type="button" className="ax-btn ax-btn-square ax-btn-bare" style={{ color: 'var(--danger)' }} aria-label="Delete note" title="Delete" onClick={() => remove(open)}><Icon name="trash" size={18} /></button>
                    </span>
                  </div>
                  <h2 style={{ fontSize: 38 }}>{open.title}</h2>
                  <p className="ax-rack-text">{open.content}</p>
                  {open.referenceId && KINDS.includes(open.referenceType ?? '') && (
                    <div className="ax-notice ax-rack-from">
                      <p>Written {open.referenceType === 'video' || open.referenceType === 'playlist' ? 'while watching' : 'while reading'} <strong>{open.referenceTitle}</strong>{open.pageNumber !== null && ` at ${placeName(open.referenceType as StudyKind, open.pageNumber)}`}</p>
                      <button type="button" className="ax-btn" onClick={() => goBack(open)}><Icon name={open.referenceType === 'video' || open.referenceType === 'playlist' ? 'play' : 'file'} size={18} />Go back to it</button>
                    </div>
                  )}
                </>
              )}
            </article>
          )}
        </div>
      )}
      <Toast text={message} onDone={() => setMessage(null)} />
    </>
  )
}

export default MyRack
