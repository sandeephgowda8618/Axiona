import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { Icon } from './ui'
import { Course, TutorSource, TutorTurn, tutorAPI } from '../services/tutor'
import { markMath } from '../utils/math'

interface TutorChatProps {
  pdfId: string | null
  currentPage: number
  /** Text the student selected in the PDF, sent with the next question */
  selection: string | null
  onClearSelection: () => void
  onOpenSource: (source: TutorSource) => void
  /** Always answer from this course, without the choice between PDF and course */
  fixedCourse?: Course | null
  /** Shown before the first question */
  intro?: string
}

/** "Operating Systems - Unit 2: Lecture 24 - Threads" is shown as "Unit 2, Lecture 24" */
const pdfLabel = (title = 'PDF') => {
  const parts = [/unit \d+/i, /\b(lecture|session|L) ?\d+/i].map(pattern => title.match(pattern)?.[0]).filter(Boolean)
  return parts.length ? parts.join(', ') : title.slice(0, 24)
}

const sourceLabel = (source: TutorSource, showPdf: boolean) =>
  showPdf ? `${pdfLabel(source.title)}, p. ${source.page}` : `Page ${source.page}`

const PDF_PROMPTS = ['Explain this page', 'Summarise this PDF', 'Ask me 3 questions about this page']
const SELECTION_PROMPTS = ['Explain this in simple words', 'Give me an example of this']

const Answer: React.FC<{ text: string; sources?: TutorSource[]; onOpenSource: (source: TutorSource) => void }> = ({ text, sources = [], onOpenSource }) => (
  <div className="ax-answer">
    <ReactMarkdown
      remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
      rehypePlugins={[[rehypeKatex, { errorColor: 'currentColor', strict: false }]]}
      components={{
        h1: ({ children }) => <h4>{children}</h4>,
        h2: ({ children }) => <h4>{children}</h4>,
        h3: ({ children }) => <h4>{children}</h4>,
        a: ({ href, children }) => {
          const [, kind, number] = href?.match(/^#(page|source)-(\d+)$/) ?? []
          const source = kind === 'page' ? { page: Number(number), snippet: '' } : sources[Number(number) - 1]
          if (!source) return <span>{children}</span>
          return (
            <button
              type="button"
              onClick={() => onOpenSource(source)}
              title={kind === 'page' ? `Go to page ${number}` : `Open ${source.title}, page ${source.page}`}
              className="ax-cite"
            >
              {kind === 'source' ? sourceLabel(source, true) : children}
            </button>
          )
        }
      }}
    >
      {markMath(text).replace(/\[p\. (\d+)\]/g, '[p. $1](#page-$1)').replace(/\[S(\d+)\]/g, '[source $1](#source-$1)')}
    </ReactMarkdown>
  </div>
)

const TutorChat: React.FC<TutorChatProps> = ({ pdfId, currentPage, selection, onClearSelection, onOpenSource, fixedCourse, intro }) => {
  const [turns, setTurns] = useState<TutorTurn[]>([])
  const [draft, setDraft] = useState('')
  const [isAnswering, setIsAnswering] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [pdfCourse, setCourse] = useState<Course | null>(null)
  const [wholeCourse, setWholeCourse] = useState(false)
  const course = fixedCourse ?? pdfCourse
  const scopeCourse = (fixedCourse || wholeCourse) && course ? course.code : null
  // In whole-course mode the conversation stays the same while different PDFs are opened
  const conversation = scopeCourse ? `course:${scopeCourse}` : pdfId
  const request = useRef<AbortController | null>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    setTurns([])
    setProblem(null)
    tutorAPI.history({ pdfId, course: scopeCourse })
      .then(history => current && setTurns(turns => [...history, ...turns]))
      .catch(error => console.warn('Could not load the conversation:', error))
    if (scopeCourse) {
      tutorAPI.openCourse(scopeCourse).catch(error => current && setProblem(error.message))
    }
    return () => {
      current = false
      request.current?.abort()
    }
  }, [conversation])

  useEffect(() => {
    if (!pdfId) return
    let current = true
    tutorAPI.open(pdfId)
      .then(opened => current && setCourse(opened.course))
      .catch(error => current && setProblem(error.message))
    return () => {
      current = false
    }
  }, [pdfId])

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [turns])

  const ask = async (text: string) => {
    const question = text.trim()
    if (!question || isAnswering) return

    const id = `pending-${Date.now()}`
    const update = (changes: Partial<TutorTurn>) =>
      setTurns(all => all.map(turn => (turn.id === id ? { ...turn, ...changes } : turn)))

    const controller = new AbortController()
    request.current = controller
    setTurns(all => [...all, { id, question, answer: '', selection }])
    setDraft('')
    setProblem(null)
    setIsAnswering(true)
    onClearSelection()
    try {
      update(await tutorAPI.ask({ question, pdfId, course: scopeCourse, currentPage, selection }, answer => update({ answer }), controller.signal))
    } catch (error: any) {
      if (!controller.signal.aborted) {
        setProblem(error.message)
        setTurns(all => all.filter(turn => turn.id !== id))
        setDraft(question)
      }
    } finally {
      if (request.current === controller) setIsAnswering(false)
    }
  }

  const clear = async () => {
    if (!window.confirm('Delete this conversation?')) return
    try {
      await tutorAPI.clear({ pdfId, course: scopeCourse })
      setTurns([])
    } catch (error: any) {
      setProblem(error.message)
    }
  }

  const prompts = selection ? SELECTION_PROMPTS : pdfId && !scopeCourse ? PDF_PROMPTS : []

  const waiting = scopeCourse ? 'Searching the course…' : pdfId ? 'Reading the PDF…' : 'Thinking…'

  return (
    <div className="ax-tutor">
      {course && !fixedCourse && (
        <div className="ax-row" role="group" aria-label="Where to search">
          {[false, true].map(whole => (
            <button key={String(whole)} type="button" className="ax-chip" aria-pressed={wholeCourse === whole} disabled={isAnswering} onClick={() => setWholeCourse(whole)}>
              {whole ? `All of ${course.name}` : 'This PDF'}
            </button>
          ))}
        </div>
      )}
      <div ref={list} className="ax-turns" aria-live="polite">
        {turns.length === 0 && (
          <p>{intro ?? (scopeCourse
            ? `Ask anything about ${course?.name}. I search all its PDFs and link the pages I used.`
            : pdfId
              ? 'I search the whole PDF and link the pages I used. You can also select text in it and ask about that.'
              : 'Open a PDF to get answers from it, or ask a general study question.')}</p>
        )}
        {turns.map(turn => (
          <React.Fragment key={turn.id}>
            <div className="ax-question">
              {turn.selection && <q>{turn.selection}</q>}
              {turn.question}
            </div>
            <div>
              {turn.answer
                ? <Answer text={turn.answer} sources={turn.sources} onOpenSource={onOpenSource} />
                : <p className="ax-soft">{isAnswering && turn.id.startsWith('pending') ? waiting : 'Stopped.'}</p>}
              {!!turn.sources?.length && (
                <div className="ax-sources">
                  {!turn.cited && <span className="ax-soft">Closest pages</span>}
                  {turn.sources.map(source => (
                    <button key={`${source.pdfId}-${source.page}`} type="button" className="ax-btn ax-btn-rose" title={source.snippet} onClick={() => onOpenSource(source)}>
                      <Icon name="file" size={18} />{sourceLabel(source, turn.answer.includes('[S') || (!!source.pdfId && source.pdfId !== pdfId))}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </React.Fragment>
        ))}
      </div>

      {problem && <p role="alert" className="ax-notice-bad">{problem}</p>}
      {selection && (
        <div className="ax-selected">
          <p>Asking about: “{selection}”</p>
          <button type="button" className="ax-btn ax-btn-square ax-btn-bare" onClick={onClearSelection} aria-label="Remove selected text"><Icon name="close" size={18} /></button>
        </div>
      )}
      {!isAnswering && (prompts.length > 0 || turns.length > 0) && (
        <div className="ax-row">
          {prompts.map(prompt => <button key={prompt} type="button" className="ax-btn ax-btn-rose" onClick={() => ask(prompt)}>{prompt}</button>)}
          {turns.length > 0 && <button type="button" className="ax-btn ax-btn-square ax-btn-bare" onClick={clear} aria-label="Delete this conversation" title="Delete this conversation"><Icon name="trash" size={18} /></button>}
        </div>
      )}
      <form className="ax-ask-row" onSubmit={event => { event.preventDefault(); ask(draft) }}>
        <textarea
          className="ax-input"
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              ask(draft)
            }
          }}
          rows={1}
          maxLength={4000}
          aria-label="Your question"
          placeholder={scopeCourse ? 'Ask about the whole subject' : pdfId ? 'Ask about this PDF' : 'Ask a question'}
        />
        {isAnswering
          ? <button type="button" className="ax-btn ax-btn-square" onClick={() => { request.current?.abort(); setIsAnswering(false) }} aria-label="Stop"><Icon name="close" /></button>
          : <button type="submit" className="ax-btn ax-btn-square ax-btn-main" disabled={!draft.trim()} aria-label="Send"><Icon name="send" /></button>}
      </form>
    </div>
  )
}

export default TutorChat
