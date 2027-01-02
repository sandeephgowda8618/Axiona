import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import axios from '../api/axios'
import { Chip, Dots, Icon, Pager, SearchBox, Select, Toast } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { StudyItem, getStudySummary, partsDone } from '../services/activity'
import { apiService } from '../services/api'
import { OpenableFile, downloadFile, getSavedFiles, prepareWorkspace, saveFile, unsaveFile } from '../services/files'

interface Material extends OpenableFile {
  subject: string
  unit: string | null
  semester: number | null
  /** Position in the course, or in the alphabet for books */
  order: number
}

const SHORT: Record<string, string> = {
  'Big data': 'BD',
  Blockchain: 'BC',
  Programming: 'PROG',
  Algorithms: 'ALGO',
  'Operating Systems': 'OS',
  'Database Management Systems': 'DBMS',
  'Database Management System': 'DBMS',
  'Database Technologies': 'DBT',
  'Internet of Things': 'IoT',
  'Explainable AI': 'XAI',
  'Generative AI and its Applications': 'GenAI',
  'Large Language Models and their Applications': 'LLM',
  'Essentials of Innovation & Entrepreneurship - II': 'EIE',
  'Human-Computer Interaction': 'HCI',
  'Mathematics for Computer Science and Engineering': 'MCSE',
  'Advanced Foundations for Machine Learning': 'AFML',
  'Automata Formal Languages and Logic': 'AFLL'
}

/** The short name students use for a subject */
export const shortName = (subject: string) =>
  SHORT[subject] ?? (subject.split(/[\s-]+/).filter(word => /^[A-Z]/.test(word) && !/^(Its|Applications)$/i.test(word)).map(word => word[0]).join('').slice(0, 5) || subject)

const PER_PAGE = 6
const FEW = 2

const loadMaterials = async (): Promise<Material[]> => {
  const { subjects } = await apiService.getStudyPESSubjects()
  return Object.entries<any>(subjects).flatMap(([subject, { units }]) =>
    Object.values<any[]>(units).flat().filter(file => file.gridFSFileId).map((file, order) => ({
      id: file.id, kind: 'material' as const, fileId: file.gridFSFileId, subject, order, pages: file.pages,
      unit: file.unit, semester: Number(file.semester) || null,
      title: file.title.startsWith(`${subject} - `) ? file.title.slice(subject.length + 3) : file.title
    })))
}

const loadBooks = async (): Promise<Material[]> => {
  const { data } = await axios.get('/pipeline/books?limit=1000')
  return data.data.filter((book: any) => book.gridFSFileId)
    .sort((a: any, b: any) => a.title.localeCompare(b.title))
    .map((book: any, order: number) => ({
      id: book._id, kind: 'book', fileId: book.gridFSFileId, title: book.title, author: book.author,
      subject: book.subject, unit: null, semester: null, pages: book.pages, order
    }))
}

const MaterialsPage: React.FC<{ books?: boolean }> = ({ books = false }) => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [files, setFiles] = useState<Material[] | null>(null)
  const [progress, setProgress] = useState(new Map<string, StudyItem>())
  const [saved, setSaved] = useState(new Set<string>())
  const [problem, setProblem] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  const query = params.get('q') ?? ''
  const subject = params.get('subject') ?? ''
  const semester = params.get('semester') ?? ''
  const sort = params.get('sort') ?? 'course'

  const change = (key: string, value: string) => {
    setPage(1)
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace: key === 'q' })
  }

  useEffect(() => {
    let current = true
    setFiles(null)
    setProblem(null)
    ;(books ? loadBooks() : loadMaterials())
      .then(found => current && setFiles(found))
      .catch(error => {
        console.error('Could not load the files:', error)
        if (current) setProblem('Could not load the files. Check that the server is running, then reload the page.')
      })
    return () => { current = false }
  }, [books])

  useEffect(() => {
    if (!user) return
    getStudySummary()
      .then(({ items }) => setProgress(new Map(items.map(item => [item.id, item]))))
      .catch(error => console.warn('Could not load reading progress:', error))
    getSavedFiles(user.id)
      .then(list => setSaved(new Set(list.map(file => file.materialId))))
      .catch(error => console.warn('Could not load saved files:', error))
  }, [user?.id])

  const subjects = useMemo(() => [...new Set((files ?? []).filter(file => !semester || String(file.semester) === semester).map(file => file.subject))].sort(), [files, semester])
  const semesters = useMemo(() => [...new Set((files ?? []).map(file => file.semester).filter(Boolean))].sort(), [files])

  const groups = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const bySubject = new Map<string, Material[]>()
    for (const file of files ?? []) {
      const text = `${file.title} ${file.subject} ${shortName(file.subject)} ${file.author ?? ''}`.toLowerCase()
      if ((subject && file.subject !== subject) || (semester && String(file.semester) !== semester) || !words.every(word => text.includes(word))) continue
      bySubject.set(file.subject, [...(bySubject.get(file.subject) ?? []), file])
    }
    const opened = (file: Material) => progress.get(file.id)?.updatedAt ?? ''
    const compare: Record<string, (a: Material, b: Material) => number> = {
      course: (a, b) => (subject ? 0 : opened(b).localeCompare(opened(a))) || a.order - b.order,
      title: (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }),
      pages: (a, b) => (b.pages || 0) - (a.pages || 0)
    }
    for (const list of bySubject.values()) list.sort(compare[sort] ?? compare.course)
    const recent = (list: Material[]) => list.reduce((latest, file) => (opened(file) > latest ? opened(file) : latest), '')
    return [...bySubject].sort((a, b) =>
      recent(b[1]).localeCompare(recent(a[1])) || (b[1][0].semester || 0) - (a[1][0].semester || 0) || a[0].localeCompare(b[0]))
  }, [files, progress, query, subject, semester, sort])

  const open = (file: Material) => {
    prepareWorkspace({ ...file, title: file.kind === 'material' ? `${file.subject} - ${file.title}` : file.title }, progress.get(file.id)?.position || 1)
    navigate('/workspace')
  }

  const download = (file: Material) => {
    setMessage('Downloading…')
    downloadFile(file.fileId, file.title).then(() => setMessage('Downloaded')).catch(() => setMessage('That download failed. Please try again.'))
  }

  const toggleSaved = async (file: Material) => {
    if (!user) return
    const isSaved = saved.has(file.id)
    try {
      if (isSaved) await unsaveFile(user.id, file.id)
      else await saveFile(user.id, file)
      setSaved(current => {
        const next = new Set(current)
        if (isSaved) next.delete(file.id)
        else next.add(file.id)
        return next
      })
      setMessage(isSaved ? 'Removed from My Rack' : 'Added to My Rack')
    } catch (error: any) {
      setMessage(`${error.message}. Please try again.`)
    }
  }

  const card = (file: Material, isFirst: boolean) => {
    const item = progress.get(file.id)
    const parts = partsDone(item)
    const label = !item ? 'Start' : parts === 5 ? 'Open' : 'Continue'
    return (
      <article key={file.id} className="ax-card">
        <div>
          <h3>{file.title}</h3>
          <span className="ax-soft">{[file.author, file.unit && !new RegExp(`unit ${file.unit}`, 'i').test(file.title) && `Unit ${file.unit}`, file.pages ? `${file.pages} ${file.pages === 1 ? 'page' : 'pages'}` : ''].filter(Boolean).join(', ')}</span>
        </div>
        <Dots done={parts} />
        <div className="ax-row">
          <button type="button" className={`ax-btn ${isFirst && item ? 'ax-btn-main' : ''}`} aria-label={`${label} ${file.title}`} onClick={() => open(file)}>{label}</button>
          <button type="button" className="ax-btn ax-btn-square" aria-label={`Download ${file.title}`} title="Download" onClick={() => download(file)}><Icon name="download" size={18} /></button>
          <button type="button" className="ax-btn ax-btn-square" aria-pressed={saved.has(file.id)} aria-label={`${file.title} in My Rack`} title={saved.has(file.id) ? 'Remove from My Rack' : 'Add to My Rack'} onClick={() => toggleSaved(file)}>
            <Icon name={saved.has(file.id) ? 'check' : 'plus'} size={18} />
          </button>
        </div>
      </article>
    )
  }

  const pages = Math.ceil(groups.length / PER_PAGE)
  const total = groups.reduce((sum, [, list]) => sum + list.length, 0)
  const units = new Map<string, Material[]>()
  if (subject && groups[0]) for (const file of groups[0][1]) {
    const unit = file.unit && sort === 'course' ? `Unit ${file.unit}` : ''
    units.set(unit, [...(units.get(unit) ?? []), file])
  }

  return (
    <>
      <div className="ax-between">
        <h1>Study materials</h1>
        <div className="ax-row" role="group" aria-label="What to show">
          <Chip on={!books} onClick={() => navigate('/study-materials')}>Course slides</Chip>
          <Chip on={books} onClick={() => navigate('/library')}>Reference books</Chip>
        </div>
      </div>
      <div className="ax-filters">
        <SearchBox label="Search" showLabel placeholder={books ? 'Search titles and authors' : 'Search titles and topics'} value={query} onChange={value => change('q', value)} />
        {!books && <Select label="Semester" value={semester} onChange={value => change('semester', value)} options={[['', 'All semesters'], ...semesters.map(number => [String(number), `Semester ${number}`] as [string, string])]} />}
        <Select label="Subject" value={subject} onChange={value => change('subject', value)} options={[['', 'All subjects'], ...subjects]} />
        <Select label="Sort by" value={sort} onChange={value => change('sort', value)} options={[['course', books ? 'Recently opened' : 'Course order'], ['title', 'Title'], ['pages', 'Pages']]} />
      </div>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      {!files && !problem && <p className="ax-soft">Loading files…</p>}
      {files && groups.length === 0 && <p className="ax-notice">Nothing matches. Try fewer words, or choose all subjects.</p>}

      {subject && groups[0] ? (
        <>
          <section className="ax-panel ax-between">
            <div className="ax-band-name" style={{ display: 'grid', gap: 8 }}>
              <h2 style={{ font: '800 58px/.9 var(--cond)', color: 'var(--wine)' }}>{shortName(subject)}</h2>
              <span>{subject}, {total} {books ? 'books' : 'files'}</span>
            </div>
            <button type="button" className="ax-btn" onClick={() => change('subject', '')}><Icon name="left" size={18} />All subjects</button>
          </section>
          {[...units].map(([unit, list]) => (
            <section key={unit}>
              {unit && <h2 style={{ marginBottom: 16 }}>{unit}</h2>}
              <div className="ax-cards">{list.map(file => card(file, false))}</div>
            </section>
          ))}
        </>
      ) : (
        <>
          {groups.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(([name, list], band) => (
            <section key={name} className="ax-band">
              <div className="ax-band-name">
                <h2>{shortName(name)}</h2>
                <span>{name}</span>
                {list.length > FEW && <button type="button" className="ax-btn ax-btn-rose" onClick={() => change('subject', name)}>See all {list.length}</button>}
              </div>
              <div className="ax-cards">{list.slice(0, FEW).map((file, index) => card(file, band === 0 && index === 0 && page === 1))}</div>
            </section>
          ))}
          {files && groups.length > 0 && (
            <div className="ax-between">
              <span className="ax-soft">{total} {books ? 'books' : 'files'} in {groups.length} {groups.length === 1 ? 'subject' : 'subjects'}</span>
              <Pager page={page} pages={pages} onChange={next => { setPage(next); window.scrollTo({ top: 0 }) }} />
            </div>
          )}
        </>
      )}
      <Toast text={message} onDone={() => setMessage(null)} />
    </>
  )
}

export default MaterialsPage
