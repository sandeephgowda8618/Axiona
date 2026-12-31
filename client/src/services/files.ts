import { API_BASE_URL } from '../config/api'
import { authFetch } from './session'

export interface OpenableFile {
  id: string
  title: string
  fileId: string
  kind: 'material' | 'book'
  subject?: string
  unit?: string | null
  author?: string
  pages?: number
}

export const fileUrl = (fileId: string) => `${API_BASE_URL}/pipeline/files/${fileId}`

/** Hands a file to the Workspace page, which reads it when it opens */
export const prepareWorkspace = (file: Pick<OpenableFile, 'id' | 'title' | 'fileId' | 'kind' | 'pages'>, page = 1) =>
  localStorage.setItem('workspaceActiveContent', JSON.stringify({
    type: file.kind,
    id: file.id,
    title: file.title,
    url: fileUrl(file.fileId),
    currentPage: page,
    pdfData: { gridFSFileId: file.fileId, pages: file.pages },
    transferredAt: new Date().toISOString()
  }))

export const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const downloadFile = async (fileId: string, title: string) => {
  const response = await fetch(fileUrl(fileId))
  if (!response.ok) throw new Error('Download failed')
  saveBlob(await response.blob(), `${title.replace(/[/\\:*?"<>|]+/g, ' ').trim()}.pdf`)
}

export interface SavedFile { materialId: string; materialType: string; title: string; subject?: string; gridFSFileId?: string; pages?: number; savedAt: string }

export const getSavedFiles = async (userId: string): Promise<SavedFile[]> => {
  const response = await authFetch(`${API_BASE_URL}/pipeline/saved-materials/user/${userId}?limit=1000`)
  if (!response.ok) throw new Error('Could not load your saved files')
  return (await response.json()).data
}

export const saveFile = async (userId: string, file: OpenableFile) => {
  const response = await authFetch(`${API_BASE_URL}/pipeline/saved-materials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId, materialId: file.id, materialType: file.kind === 'book' ? 'reference_book' : 'pes_material',
      title: file.title, subject: file.subject, unit: file.unit, gridFSFileId: file.fileId, author: file.author, pages: file.pages
    })
  })
  if (!response.ok) throw new Error('Could not add it to your rack')
}

export const unsaveFile = async (userId: string, id: string) => {
  const response = await authFetch(`${API_BASE_URL}/pipeline/saved-materials/${encodeURIComponent(id)}?userId=${userId}`, { method: 'DELETE' })
  if (!response.ok) throw new Error('Could not remove it from your rack')
}
