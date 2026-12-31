import { API_BASE_URL } from '../config/api'
import { authFetch } from './session'

export interface TutorSource {
  page: number
  snippet: string
  pdfId?: string
  title?: string
  /** GridFS id, used to open the PDF */
  fileId?: string
}

export interface Course {
  code: string
  name: string
}

/** What a conversation is about: one PDF, a whole course, or neither. */
export interface Scope {
  pdfId: string | null
  course: string | null
}

export interface TutorAnswer {
  answer: string
  sources: TutorSource[]
  /** false when the PDF does not contain the answer */
  covered: boolean
  /** false when the sources are only the closest pages, not pages the answer names */
  cited: boolean
}

export interface TutorTurn extends Partial<TutorAnswer> {
  id: string
  question: string
  answer: string
  selection?: string | null
}

interface Question extends Scope {
  question: string
  currentPage: number
  selection: string | null
}

const errorMessage = async (response: Response) => {
  const body = await response.json().catch(() => ({}))
  return body.error || body.message || 'The tutor could not answer. Please try again.'
}

const historyUrl = ({ pdfId, course }: Scope) => {
  const params = new URLSearchParams()
  if (course) params.set('course', course)
  else if (pdfId) params.set('pdfId', pdfId)
  return `${API_BASE_URL}/pipeline/workspace/chat/history?${params}`
}

export const tutorAPI = {
  /** Has the AI service read the PDF now, so the first answer is quicker. */
  open: async (pdfId: string): Promise<{ course: Course | null }> => {
    const response = await authFetch(`${API_BASE_URL}/pipeline/workspace/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pdfId })
    })
    if (!response.ok) throw new Error(await errorMessage(response))
    return (await response.json()).data
  },

  openCourse: async (code: string): Promise<{ pdfs: number }> => {
    const response = await authFetch(`${API_BASE_URL}/pipeline/workspace/courses/${encodeURIComponent(code)}/open`, { method: 'POST' })
    if (!response.ok) throw new Error(await errorMessage(response))
    return (await response.json()).data
  },

  history: async (scope: Scope): Promise<TutorTurn[]> => {
    const response = await authFetch(historyUrl(scope))
    if (!response.ok) throw new Error(await errorMessage(response))
    return (await response.json()).data
  },

  clear: async (scope: Scope): Promise<void> => {
    const response = await authFetch(historyUrl(scope), { method: 'DELETE' })
    if (!response.ok) throw new Error(await errorMessage(response))
  },

  /** Streams the answer: onText gets the text so far, the promise resolves with the checked answer. */
  ask: async (question: Question, onText: (text: string) => void, signal: AbortSignal): Promise<TutorAnswer> => {
    const response = await authFetch(`${API_BASE_URL}/pipeline/workspace/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(question),
      signal
    })
    if (!response.ok || !response.body) throw new Error(await errorMessage(response))

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffered = ''
    let text = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffered += decoder.decode(value, { stream: true })
      const lines = buffered.split('\n')
      buffered = lines.pop() || ''
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line)
        if (event.type === 'token') onText((text += event.text))
        if (event.type === 'error') throw new Error(event.message)
        if (event.type === 'done') return event
      }
    }
    throw new Error('The answer was cut off. Please try again.')
  }
}
