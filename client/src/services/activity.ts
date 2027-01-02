import { useEffect, useRef } from 'react'
import { API_BASE_URL } from '../config/api'
import { authFetch } from './session'

export type StudyKind = 'material' | 'book' | 'video' | 'playlist'

export interface StudyItem {
  id: string
  kind: StudyKind
  title: string
  fileId?: string | null
  /** A page, seconds into a video, or a lecture number in a playlist */
  position: number
  furthest: number
  total: number
  updatedAt: string
}

export interface StudySummary {
  week: { day: string; seconds: number }[]
  streak: number
  notes: number
  lastQuiz: { percentage: number; at: string } | null
  items: StudyItem[]
}

/** The student's own calendar day, as YYYY-MM-DD */
export const localDay = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const getStudySummary = async (): Promise<StudySummary> => {
  const response = await authFetch(`${API_BASE_URL}/activity/summary?day=${localDay()}`)
  if (!response.ok) throw new Error('Could not load your progress')
  return (await response.json()).data
}

export const clock = (seconds: number) => {
  const whole = Math.floor(seconds)
  const parts = [Math.floor(whole / 60) % 60, whole % 60].map(part => String(part).padStart(2, '0'))
  return (whole >= 3600 ? [Math.floor(whole / 3600), ...parts] : parts).join(':')
}

/** "page 12", "04:10" or "lecture 3" */
export const placeName = (kind: StudyKind, position: number) =>
  kind === 'video' ? clock(position) : `${kind === 'playlist' ? 'lecture' : 'page'} ${position}`

/** Filled circles out of five */
export const partsDone = (item?: Pick<StudyItem, 'furthest' | 'total'>) =>
  item && item.total ? Math.min(5, Math.max(1, Math.round((item.furthest / item.total) * 5))) : item ? 1 : 0

type Tracked = Pick<StudyItem, 'id' | 'kind' | 'title' | 'fileId' | 'position' | 'total'>

const REPORT_EVERY = 30

/** Records study time and position while this tab is visible */
export const useStudyTracker = (item: Tracked | null) => {
  const latest = useRef(item)
  latest.current = item
  const id = item?.id

  useEffect(() => {
    if (!id) return
    let since = Date.now()
    let open = latest.current
    const report = () => {
      if (latest.current?.id === id) open = latest.current
      const seconds = document.hidden && Date.now() - since < 1000 ? 0 : Math.min(120, Math.round((Date.now() - since) / 1000))
      since = Date.now()
      authFetch(`${API_BASE_URL}/activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ day: localDay(), seconds, item: open }),
        keepalive: true
      }).catch(error => console.warn('Could not record study time:', error))
    }
    const onVisibility = () => {
      if (document.hidden) report()
      else since = Date.now()
    }
    const first = setTimeout(report, 3000)
    const timer = setInterval(() => { if (!document.hidden) report() }, REPORT_EVERY * 1000)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      if (!document.hidden) report()
    }
  }, [id])
}
