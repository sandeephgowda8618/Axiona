import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Bot, Send, Square, Trash2, X } from 'lucide-react'
import { Course, TutorSource, TutorTurn, tutorAPI } from '../services/tutor'

interface TutorChatProps {
  pdfId: string | null
  title?: string
  currentPage: number
  /** Text the student selected in the PDF, sent with the next question */
  selection: string | null
  onClearSelection: () => void
  onOpenSource: (source: TutorSource) => void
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
  <div className="text-sm leading-relaxed break-words">
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-1">{children}</ol>,
        h1: ({ children }) => <h4 className="font-semibold mt-3 mb-1">{children}</h4>,
        h2: ({ children }) => <h4 className="font-semibold mt-3 mb-1">{children}</h4>,
        h3: ({ children }) => <h4 className="font-semibold mt-3 mb-1">{children}</h4>,
        pre: ({ children }) => <pre className="bg-gray-800 text-gray-100 rounded p-3 mb-2 overflow-x-auto text-xs">{children}</pre>,
        table: ({ children }) => <div className="overflow-x-auto mb-2"><table className="text-xs border-collapse">{children}</table></div>,
        th: ({ children }) => <th className="border border-gray-300 px-2 py-1 text-left">{children}</th>,
        td: ({ children }) => <td className="border border-gray-300 px-2 py-1">{children}</td>,
        a: ({ href, children }) => {
          const [, kind, number] = href?.match(/^#(page|source)-(\d+)$/) ?? []
          const source = kind === 'page' ? { page: Number(number), snippet: '' } : sources[Number(number) - 1]
          if (!source) return <span>{children}</span>
          return (
            <button
              type="button"
              onClick={() => onOpenSource(source)}
              title={kind === 'page' ? `Go to page ${number}` : `Open ${source.title}, page ${source.page}`}
              className="text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded px-1 text-xs font-medium whitespace-nowrap"
            >
              {kind === 'source' ? sourceLabel(source, true) : children}
            </button>
          )
        }
      }}
    >
      {text.replace(/\[p\. (\d+)\]/g, '[p. $1](#page-$1)').replace(/\[S(\d+)\]/g, '[source $1](#source-$1)')}
    </ReactMarkdown>
  </div>
)

const TutorChat: React.FC<TutorChatProps> = ({ pdfId, title, currentPage, selection, onClearSelection, onOpenSource }) => {
  const [turns, setTurns] = useState<TutorTurn[]>([])
  const [draft, setDraft] = useState('')
  const [isAnswering, setIsAnswering] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [course, setCourse] = useState<Course | null>(null)
  const [wholeCourse, setWholeCourse] = useState(false)
  const scopeCourse = wholeCourse && course ? course.code : null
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

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {course && (
        <div className="flex gap-1 p-2 border-b border-gray-200 text-xs" role="group" aria-label="Where to search">
          {[false, true].map(whole => (
            <button
              key={String(whole)}
              type="button"
              aria-pressed={wholeCourse === whole}
              disabled={isAnswering}
              onClick={() => setWholeCourse(whole)}
              className={`flex-1 rounded px-2 py-1.5 truncate ${wholeCourse === whole ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              {whole ? `All of ${course.name}` : 'This PDF'}
            </button>
          ))}
        </div>
      )}
      <div ref={list} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4" aria-live="polite">
        {turns.length === 0 && (
          <div className="text-sm text-gray-600">
            <Bot className="h-6 w-6 text-indigo-600 mb-2" />
            {scopeCourse
              ? <p>Ask anything about {course?.name}. I search all its PDFs and link the pages I used.</p>
              : pdfId
              ? <p>Ask anything about “{title}”. I search the whole PDF and link the pages I used. You can also select text in the PDF and ask about it.</p>
              : <p>Open a PDF to get answers from it, or ask a general study question.</p>}
          </div>
        )}

        {turns.map(turn => (
          <div key={turn.id} className="space-y-2">
            <div className="ml-8 bg-indigo-600 text-white rounded-lg px-3 py-2 text-sm break-words">
              {turn.selection && (
                <p className="border-l-2 border-indigo-300 pl-2 mb-1 text-xs text-indigo-100 line-clamp-3">{turn.selection}</p>
              )}
              {turn.question}
            </div>
            <div className="bg-gray-100 text-gray-800 rounded-lg px-3 py-2">
              {turn.answer
                ? <Answer text={turn.answer} sources={turn.sources} onOpenSource={onOpenSource} />
                : <p className="text-sm text-gray-500">{isAnswering && turn.id.startsWith('pending') ? (scopeCourse ? 'Searching the course…' : pdfId ? 'Reading the PDF…' : 'Thinking…') : 'Stopped.'}</p>}
              {!!turn.sources?.length && (
                <div className="mt-2 pt-2 border-t border-gray-200 flex flex-wrap items-center gap-1 text-xs text-gray-500">
                  <span>{turn.cited ? 'Sources:' : 'Closest pages:'}</span>
                  {turn.sources.map(source => (
                    <button
                      key={`${source.pdfId}-${source.page}`}
                      type="button"
                      onClick={() => onOpenSource(source)}
                      title={source.snippet}
                      className="bg-white border border-gray-300 hover:border-indigo-500 hover:text-indigo-700 rounded px-1.5 py-0.5"
                    >
                      {sourceLabel(source, turn.answer.includes('[S') || (!!source.pdfId && source.pdfId !== pdfId))}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 border-t bg-gray-50 space-y-2">
        {problem && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{problem}</p>}
        {selection && (
          <div className="flex items-start gap-2 text-xs text-gray-700 bg-yellow-50 border border-yellow-200 rounded px-2 py-1.5">
            <p className="flex-1 line-clamp-2">Asking about: “{selection}”</p>
            <button type="button" onClick={onClearSelection} aria-label="Remove selected text"><X className="h-4 w-4" /></button>
          </div>
        )}
        {prompts.length > 0 && !isAnswering && (
          <div className="flex flex-wrap gap-1.5">
            {prompts.map(prompt => (
              <button
                key={prompt}
                type="button"
                onClick={() => ask(prompt)}
                className="text-xs border border-gray-300 bg-white hover:border-indigo-500 hover:text-indigo-700 rounded-full px-2.5 py-1"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={event => {
            event.preventDefault()
            ask(draft)
          }}
        >
          <textarea
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                ask(draft)
              }
            }}
            rows={2}
            maxLength={4000}
            aria-label="Your question"
            placeholder={scopeCourse ? 'Ask about the whole subject…' : pdfId ? 'Ask about this PDF…' : 'Ask a question…'}
            className="flex-1 p-2 border border-gray-300 rounded-lg text-sm resize-none"
          />
          {isAnswering ? (
            <button type="button" onClick={() => { request.current?.abort(); setIsAnswering(false) }} aria-label="Stop" className="p-3 bg-gray-700 text-white rounded-lg hover:bg-gray-800">
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim()} aria-label="Send" className="p-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40">
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
        {turns.length > 0 && !isAnswering && (
          <button type="button" onClick={clear} className="flex items-center gap-1 text-xs text-gray-500 hover:text-red-700">
            <Trash2 className="h-3 w-3" /> Clear conversation
          </button>
        )}
      </div>
    </div>
  )
}

export default TutorChat
