import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Chip, Input, Select } from '../components/ui'
import type { QuizOn } from './RoadmapPage'
import { Level, QuizChoice, SubjectFiles, getSubjectFiles, makeQuiz } from '../services/quizMaker'

/** Passed by the Workspace: the open PDF and the page the student is on */
export interface QuizFrom { pdfId: string; title: string; page: number; pages: number }
type Source = 'subject' | 'pdf' | 'text'

const LEVELS: [Level, string, string][] = [
  ['easy', 'Easy', 'Definitions and basic facts'],
  ['medium', 'Medium', 'Explain, compare and apply'],
  ['hard', 'Hard', 'Work through a situation']
]
const ENOUGH_TEXT = 300

const QuizMaker: React.FC = () => {
  const given = useLocation().state as Partial<QuizFrom & QuizOn> | null
  const from = given?.pdfId ? given as QuizFrom : null
  const isLevelCheck = !!given?.isLevelCheck
  const navigate = useNavigate()
  const [subjects, setSubjects] = useState<SubjectFiles[]>([])
  const [source, setSource] = useState<Source>(from ? 'pdf' : 'subject')
  const [code, setCode] = useState(given?.course ?? '')
  const [units, setUnits] = useState<number[]>(given?.units ?? [])
  const [topic, setTopic] = useState('')
  const [pdfId, setPdfId] = useState('')
  const [pages, setPages] = useState({ first: '', last: '' })
  const [text, setText] = useState('')
  const [level, setLevel] = useState<Level>(isLevelCheck ? 'medium' : 'easy')
  const [mcq, setMcq] = useState(isLevelCheck ? String(Math.min(12, 2 * given!.units!.length)) : '5')
  const [written, setWritten] = useState('0')
  const [timed, setTimed] = useState(!isLevelCheck)
  const [progress, setProgress] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [short, setShort] = useState<{ quizId: string; questions: number; requested: number } | null>(null)
  const stop = useRef<AbortController | null>(null)

  useEffect(() => {
    getSubjectFiles().then(setSubjects).catch(error => {
      console.error('Could not load the subjects:', error)
      setProblem('Could not load your subjects. Check that the server is running, then reload the page.')
    })
    return () => stop.current?.abort()
  }, [])

  const subject = subjects.find(item => item.code === code)
  const file = from ? { id: from.pdfId, title: from.title, pages: from.pages } : subject?.files.find(item => item.id === pdfId)
  const total = Number(mcq) + Number(written)
  const isReady = total > 0 && (source === 'subject' ? !!subject : source === 'pdf' ? !!file : text.trim().length >= ENOUGH_TEXT)

  const choose = (next: string) => { setCode(next); setUnits([]); setPdfId('') }

  const start = async (event: React.FormEvent) => {
    event.preventDefault()
    const levelName = LEVELS.find(([value]) => value === level)![1]
    const unitName = units.length ? `, unit ${units.join(', ')}` : ''
    const picked: Pick<QuizChoice, 'subject' | 'title'> & Partial<QuizChoice> =
      source === 'subject' ? { course: code, units, perUnit: isLevelCheck && !topic.trim(), topic: topic.trim() || undefined, subject: subject!.name, title: `${isLevelCheck ? 'Level check: ' : ''}${topic.trim() ? topic.trim()[0].toUpperCase() + topic.trim().slice(1) : subject!.name}${unitName} (${levelName})` }
        : source === 'pdf' ? { pdfId: file!.id, firstPage: Number(pages.first) || undefined, lastPage: Number(pages.last) || undefined, subject: subject?.name ?? file!.title.split(' - ')[0], title: `${file!.title} (${levelName})` }
          : { text, subject: 'My own text', title: `My own text (${levelName})` }
    const controller = new AbortController()
    stop.current = controller
    setProblem(null)
    setShort(null)
    setProgress(0)
    try {
      const made = await makeQuiz({ ...picked, level, mcq: Number(mcq), written: Number(written), timed }, setProgress, controller.signal)
      if (made.questions < made.requested) setShort(made)
      else navigate(`/quiz/${made.quizId}`)
    } catch (error: any) {
      if (!controller.signal.aborted) setProblem(error.message)
    } finally {
      if (!controller.signal.aborted || stop.current === controller) setProgress(null)
    }
  }

  if (progress !== null) {
    return (
      <>
        <h1>Making your quiz</h1>
        <section className="ax-panel ax-making" aria-live="polite">
          <strong className="ax-big">{progress} of {total}</strong>
          <p>questions ready. Each one is written from your material and checked, which takes about 15 to 30 seconds. Keep this page open.</p>
          <span className="ax-dots" aria-hidden="true">{Array.from({ length: total }, (_, index) => <i key={index} className={index < progress ? 'on' : ''} />)}</span>
          <button type="button" className="ax-btn" onClick={() => stop.current?.abort()}>Stop</button>
        </section>
      </>
    )
  }

  if (short) {
    return (
      <>
        <h1>Your quiz is ready</h1>
        <section className="ax-panel ax-pickup">
          <div><h2>{short.questions} of {short.requested} questions</h2><p>Some questions did not pass the check, so I left them out. Choose more pages or units to get a longer quiz.</p></div>
          <div className="ax-row"><Link to={`/quiz/${short.quizId}`} className="ax-btn ax-btn-main">Start quiz</Link><button type="button" className="ax-btn" onClick={() => setShort(null)}>Change it</button></div>
        </section>
      </>
    )
  }

  const numbers = (most: number) => Array.from({ length: most + 1 }, (_, index) => String(index))
  return (
    <form className="ax-admin-form" onSubmit={start}>
      <h1>{isLevelCheck ? 'Check my level' : 'Make a quiz'}</h1>
      {isLevelCheck && <p className="ax-soft">Two questions from each unit show what you know already. Your roadmap follows the result.</p>}
      <fieldset className="ax-choice">
        <legend>What it is about</legend>
        {!from && (
          <div className="ax-row">
            <Chip on={source === 'subject'} onClick={() => setSource('subject')}>A subject</Chip>
            <Chip on={source === 'pdf'} onClick={() => setSource('pdf')}>One PDF</Chip>
            <Chip on={source === 'text'} onClick={() => setSource('text')}>My own text</Chip>
          </div>
        )}
        {from && <p><strong>{from.title}</strong></p>}
        {source !== 'text' && !from && <Select label="Subject" value={code} onChange={choose} options={[['', subjects.length ? 'Choose a subject' : 'Loading…'], ...subjects.map(item => [item.code, item.name] as [string, string])]} />}
        {source === 'subject' && subject && (
          <>
            {subject.units.length > 0 && (
              <div className="ax-row" role="group" aria-label="Units">
                <Chip on={!units.length} onClick={() => setUnits([])}>All units</Chip>
                {subject.units.map(unit => <Chip key={unit} on={units.includes(unit)} onClick={() => setUnits(current => (current.includes(unit) ? current.filter(item => item !== unit) : [...current, unit].sort()))}>Unit {unit}</Chip>)}
              </div>
            )}
            <Input label="Topic (optional)" maxLength={200} placeholder="For example: deadlock" value={topic} onChange={event => setTopic(event.target.value)} />
          </>
        )}
        {source === 'pdf' && !from && subject && <Select label="PDF" value={pdfId} onChange={setPdfId} options={[['', 'Choose a PDF'], ...subject.files.map(item => [item.id, item.title] as [string, string])]} />}
        {source === 'pdf' && file && (
          <>
            <div className="ax-pair">
              <Input label="From page" type="number" min={1} max={file.pages || undefined} placeholder="1" value={pages.first} onChange={event => setPages({ ...pages, first: event.target.value })} />
              <Input label="To page" type="number" min={Number(pages.first) || 1} max={file.pages || undefined} placeholder={file.pages ? String(file.pages) : 'Last'} value={pages.last} onChange={event => setPages({ ...pages, last: event.target.value })} />
            </div>
            {from && <button type="button" className="ax-btn" style={{ justifySelf: 'start' }} onClick={() => setPages({ first: String(Math.max(1, from.page - 2)), last: String(Math.min(from.pages || from.page + 2, from.page + 2)) })}>Only around page {from.page}</button>}
          </>
        )}
        {source === 'text' && (
          <div className="ax-field"><label htmlFor="own-text">Your text</label><textarea id="own-text" className="ax-input" rows={8} maxLength={20000} placeholder="Paste your notes here" value={text} onChange={event => setText(event.target.value)} />
            {text.trim().length < ENOUGH_TEXT && <small className="ax-soft">At least {ENOUGH_TEXT} characters, about one paragraph</small>}</div>
        )}
      </fieldset>
      <fieldset className="ax-choice">
        <legend>How hard</legend>
        <div className="ax-levels">
          {LEVELS.map(([value, name, hint]) => (
            <label key={value} className={level === value ? 'on' : ''}><input type="radio" name="level" checked={level === value} onChange={() => setLevel(value)} /><strong>{name}</strong><span className="ax-soft">{hint}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset className="ax-choice">
        <legend>Questions</legend>
        <div className="ax-pair">
          <Select label="Multiple choice" value={mcq} onChange={setMcq} options={numbers(20)} />
          <Select label="Written answers" value={written} onChange={setWritten} options={numbers(10)} />
        </div>
        <label className="ax-tick"><input type="checkbox" checked={timed} onChange={event => setTimed(event.target.checked)} />Set a time limit</label>
      </fieldset>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      <button type="submit" className="ax-btn ax-btn-main" disabled={!isReady}>Make quiz</button>
    </form>
  )
}

export default QuizMaker
