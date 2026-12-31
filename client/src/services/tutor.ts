import { API_BASE_URL } from '../config/api'
import { authFetch } from './session'

export interface TutorSource {
  page: number
  snippet: string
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

interface Question {
  question: string
  pdfId: string | null
  currentPage: number
  selection: string | null
}

const errorMessage = async (response: Response) => {
  const body = await response.json().catch(() => ({}))
  return body.error || body.message || 'The tutor could not answer. Please try again.'
}

const historyUrl = (pdfId: string | null) =>
  `${API_BASE_URL}/pipeline/workspace/chat/history${pdfId ? `?pdfId=${encodeURIComponent(pdfId)}` : ''}`

export const tutorAPI = {
  /** Has the AI service read the PDF now, so the first answer is quicker. */
  open: async (pdfId: string): Promise<void> => {
    const response = await authFetch(`${API_BASE_URL}/pipeline/workspace/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pdfId })
    })
    if (!response.ok) throw new Error(await errorMessage(response))
  },

  history: async (pdfId: string | null): Promise<TutorTurn[]> => {
    const response = await authFetch(historyUrl(pdfId))
    if (!response.ok) throw new Error(await errorMessage(response))
    return (await response.json()).data
  },

  clear: async (pdfId: string | null): Promise<void> => {
    const response = await authFetch(historyUrl(pdfId), { method: 'DELETE' })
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
