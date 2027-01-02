import axios from '../api/axios'

export type Goal = 'exam' | 'understand' | 'revise'
export interface Lecture { id: string; title: string; fullTitle: string; fileId: string; pages: number; isDone: boolean }
export interface PlanUnit {
  unit: number
  title: string
  state: 'done' | 'now' | 'later'
  /** Read, but the quiz results are still low */
  needsReview: boolean
  hours: number
  week: [number, number] | null
  known: number
  source: 'rating' | 'quiz'
  answers: number
  weak: { topic: string; pdfId: string; page: number }[]
  lectures: Lecture[]
}
export interface Roadmap {
  course: { code: string; name: string }
  goal: Goal
  hoursPerWeek: number
  deadline: string | null
  ratings: Record<string, number>
  units: PlanUnit[]
  hoursLeft: number
  weeksLeft: number
  hoursAvailable?: number
  isOnTime?: boolean
  hoursPerWeekNeeded?: number | null
  videos: { id: string; title: string; channel: string }[]
}
export interface RoadmapChoice { course: string; goal: Goal; hoursPerWeek: number; deadline: string | null; ratings: Record<number, number>; units: number[] }

/** null when the student has no roadmap yet */
export const getRoadmap = async (): Promise<Roadmap | null> => {
  try {
    return (await axios.get('/roadmap')).data.data
  } catch (error: any) {
    if (error.response?.status === 404) return null
    throw error
  }
}
export const saveRoadmap = async (choice: RoadmapChoice): Promise<Roadmap> => (await axios.put('/roadmap', choice)).data.data
export const markLectures = async (ids: string[], isDone: boolean): Promise<Roadmap> => (await axios.patch('/roadmap/lectures', { ids, isDone })).data.data

export const weekName = ([from, to]: [number, number]) => (from === to ? `week ${from}` : `weeks ${from} to ${to}`)
export const hoursName = (hours: number) => `${hours} ${hours === 1 ? 'hour' : 'hours'}`
