import { API_BASE_URL } from '../config/api'
import { StudyKind } from './activity'
import { authFetch } from './session'

export interface Note {
  _id: string
  title: string
  content: string
  context?: string
  referenceId: string | null
  /** What the note was written about; older notes can hold other values */
  referenceType: StudyKind | string | null
  referenceTitle: string | null
  pageNumber: number | null
  tags: string[]
  createdAt: string
  updatedAt: string
}

export type NoteDraft = Pick<Note, 'title' | 'content'> & Partial<Pick<Note, 'referenceId' | 'referenceType' | 'referenceTitle' | 'pageNumber' | 'tags' | 'context'>>

const call = async (path: string, method = 'GET', body?: unknown) => {
  const response = await authFetch(`${API_BASE_URL}/pipeline/notes${path}`, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Something went wrong with your notes')
  return result.data
}

export const notesAPI = {
  all: (userId: string): Promise<Note[]> => call(`/user/${userId}?limit=1000`),
  about: (userId: string, kind: StudyKind, id: string): Promise<Note[]> =>
    call(`/reference/${kind}/${encodeURIComponent(id)}?userId=${userId}`),
  add: (userId: string, note: NoteDraft): Promise<Note> => call('', 'POST', { ...note, userId }),
  update: (userId: string, id: string, note: Partial<NoteDraft>): Promise<Note> => call(`/${id}`, 'PUT', { ...note, userId }),
  remove: (userId: string, id: string) => call(`/${id}?userId=${userId}`, 'DELETE')
}
