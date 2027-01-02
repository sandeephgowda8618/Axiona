import axios from '../api/axios'
import { API_BASE_URL } from '../config/api'
import { authFetch } from './session'

export type Level = 'easy' | 'medium' | 'hard'

export interface QuizChoice {
  course?: string
  units?: number[]
  /** Takes the units in turn, to see what the student knows of each */
  perUnit?: boolean
  topic?: string
  pdfId?: string
  firstPage?: number
  lastPage?: number
  text?: string
  /** Names for the saved quiz */
  subject: string
  title: string
  level: Level
  mcq: number
  written: number
  timed: boolean
}

export interface SubjectFiles {
  code: string
  name: string
  semester: number
  units: number[]
  unitTitles: Record<number, string>
  files: { id: string; title: string; pages?: number }[]
}

/** Courses that have files, with the units and files they have */
export const getSubjectFiles = async (): Promise<SubjectFiles[]> => {
  const [curriculum, materials] = await Promise.all([axios.get('/pipeline/curriculum'), axios.get('/pipeline/studypes/subjects')])
  const plain = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim()
  const bySubject = new Map(Object.entries<any>(materials.data.subjects).map(([name, subject]) => [plain(name), Object.values<any[]>(subject.units).flat()]))
  return curriculum.data.data.courses
    .map((course: any) => {
      const files = [course.name, ...course.aliases].flatMap((name: string) => bySubject.get(plain(name)) ?? []).filter(file => file.gridFSFileId)
      return {
        code: course.code,
        name: course.name,
        semester: course.semester,
        units: [...new Set(files.map(file => Number(file.unit)).filter(Boolean))].sort((a, b) => a - b),
        unitTitles: Object.fromEntries((course.units ?? []).map((unit: any) => [unit.unit, unit.title])),
        files: files.map(file => ({ id: String(file._id ?? file.id), title: file.title.replace(`${course.name} - `, ''), pages: file.pages }))
      }
    })
    .filter((course: SubjectFiles) => course.files.length > 0)
    .sort((a: SubjectFiles, b: SubjectFiles) => a.name.localeCompare(b.name))
}

/** Reports each finished question, and resolves once the quiz is saved. */
export const makeQuiz = async (choice: QuizChoice, onProgress: (done: number) => void, signal: AbortSignal): Promise<{ quizId: string; questions: number; requested: number }> => {
  const response = await authFetch(`${API_BASE_URL}/quizzes/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(choice),
    signal
  })
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error || body.message || 'The quiz could not be made. Please try again.')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffered += decoder.decode(value, { stream: true })
    const lines = buffered.split('\n')
    buffered = lines.pop() || ''
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line)
      if (event.type === 'progress') onProgress(event.done)
      if (event.type === 'error') throw new Error(event.message)
      if (event.type === 'done') return event
    }
  }
  throw new Error('The quiz was cut off. Please try again.')
}
