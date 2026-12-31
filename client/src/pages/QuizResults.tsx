import React, { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import axios from '../api/axios'
import { clock } from '../services/activity'
import type { ExamQuestion } from './QuizExam'

interface AnswerResult { questionId: string; userAnswer: unknown; correctAnswer?: unknown; explanation?: string; isCorrect: boolean | null; marks: number; maxMarks: number }
interface Result { score: number; totalMarks: number; percentage: number; status: string; timeSpent: number; results?: AnswerResult[] }

const show = (answer: unknown) => ([] as unknown[]).concat(answer ?? []).join(', ') || 'No answer'

const QuizResults: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>()
  const passed = useLocation().state as { title: string; result: Result; questions: ExamQuestion[] } | null
  const [found, setFound] = useState<{ title: string; result: Result } | null>(passed)
  const [problem, setProblem] = useState<string | null>(null)

  // Opened from a link or after a refresh: show the latest attempt
  useEffect(() => {
    if (passed) return
    axios.get('/quizzes/attempts/me').then(({ data }) => {
      const attempt = data.data.find((item: any) => item.quizId?._id === quizId)
      if (attempt) setFound({ title: attempt.quizId.title, result: attempt })
      else setProblem('You have not taken this quiz yet.')
    }).catch(() => setProblem('Could not load your result. Please reload the page.'))
  }, [quizId])

  if (!found) return <p className={problem ? 'ax-notice' : 'ax-soft'}>{problem ?? 'Loading your result…'}</p>
  const { title, result } = found
  const results = passed ? result.results ?? [] : []
  const right = (result.results ?? []).filter(item => item.isCorrect).length
  const waiting = result.status !== 'graded'

  return (
    <>
      <h1>{title}</h1>
      <section className="ax-panel ax-pickup">
        <div>
          <strong className="ax-big" style={{ fontSize: 72 }}>{waiting ? `${result.score}/${result.totalMarks}` : `${result.percentage}%`}</strong>
          <p>{waiting
            ? 'Marks so far. Your written answers still need marking.'
            : `${result.score} of ${result.totalMarks} marks, ${right} of ${result.results?.length ?? 0} correct, in ${clock(result.timeSpent)}.`}</p>
        </div>
        <Link to="/quiz" className="ax-btn ax-btn-main">Back to quizzes</Link>
      </section>
      {results.length > 0 && (
        <section>
          <h2 style={{ marginBottom: 16 }}>Your answers</h2>
          <div className="ax-list">
            {results.map((item, index) => (
              <div key={item.questionId} className={`ax-step ${item.isCorrect ? 'done' : ''}`} style={{ alignItems: 'start' }}>
                <b aria-hidden="true">{index + 1}</b>
                <div style={{ display: 'grid', gap: 8 }}>
                  <h3>{passed?.questions.find(question => question.id === item.questionId)?.question}</h3>
                  <p style={{ whiteSpace: 'pre-wrap' }}>Your answer: {show(item.userAnswer)}</p>
                  {item.isCorrect !== true && item.correctAnswer !== undefined && <p><strong>Correct answer: {show(item.correctAnswer)}</strong></p>}
                  {item.explanation && <p className="ax-soft">{item.explanation}</p>}
                </div>
                <strong>{item.isCorrect === null ? 'To be marked' : `${item.marks}/${item.maxMarks}`}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

export default QuizResults
