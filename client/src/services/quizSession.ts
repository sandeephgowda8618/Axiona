/** A quiz in progress, kept in this browser so a refresh or a closed tab does not lose answers. */
export interface QuizSession {
  title: string
  startedAt: number
  /** null for a quiz without a time limit */
  endsAt: number | null
  current: number
  total: number
  answers: Record<string, unknown>
  marked: string[]
  visited: string[]
  rough: string
}

const key = (userId: string, quizId: string) => `axionaQuiz:${userId}:${quizId}`

export const readQuizSession = (userId: string, quizId: string): QuizSession | null => {
  try {
    return JSON.parse(localStorage.getItem(key(userId, quizId)) || 'null')
  } catch {
    return null
  }
}

export const saveQuizSession = (userId: string, quizId: string, session: QuizSession) =>
  localStorage.setItem(key(userId, quizId), JSON.stringify(session))

export const clearQuizSession = (userId: string, quizId: string) => localStorage.removeItem(key(userId, quizId))

/** The unfinished quiz that was started last */
export const unfinishedQuiz = (userId: string): (QuizSession & { quizId: string }) | null => {
  const prefix = key(userId, '')
  return Object.keys(localStorage)
    .filter(name => name.startsWith(prefix))
    .map(name => ({ quizId: name.slice(prefix.length), session: readQuizSession(userId, name.slice(prefix.length)) }))
    .filter((entry): entry is { quizId: string; session: QuizSession } => !!entry.session && (!entry.session.endsAt || entry.session.endsAt > Date.now()))
    .map(({ quizId, session }) => ({ ...session, quizId }))
    .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null
}
