import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import axios from '../api/axios'
import MathText from '../components/MathText'
import { getErrorMessage } from '../api/studyAI'
import { clock } from '../services/activity'
import { prepareWorkspace } from '../services/files'

interface Point { name: string; status: 'full' | 'partial' | 'wrong' | 'missing'; marks: number; maxMarks: number; comment: string }
interface AnswerResult {
  questionId: string
  question?: string
  type?: string
  userAnswer: unknown
  correctAnswer?: unknown
  explanation?: string
  isCorrect: boolean | null
  canBeMarked?: boolean
  marks: number
  maxMarks: number
  points?: Point[]
  feedback?: string
  confidence?: 'high' | 'low'
  source?: { pdfId?: string; fileId?: string; title?: string; page?: number }
}
interface Attempt { _id: string; title: string; score: number; totalMarks: number; percentage: number; status: string; timeSpent: number; results: AnswerResult[] }

const show = (answer: unknown) => ([] as unknown[]).concat(answer ?? []).join(', ') || 'No answer'
const STATUS = { full: 'Correct', partial: 'Partly', wrong: 'Wrong', missing: 'Missing' }

const QuizResults: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>()
  const attemptId = useSearchParams()[0].get('attempt')
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [isMarking, setIsMarking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const mark = async (id: string) => {
    setIsMarking(true)
    setProblem(null)
    try {
      setAttempt((await axios.post(`/quizzes/attempts/${id}/mark`, {}, { timeout: 0 })).data.data)
    } catch (error) {
      setProblem(getErrorMessage(error, 'Your written answers could not be marked. They are saved, so you can try again.'))
    } finally {
      setIsMarking(false)
    }
  }

  useEffect(() => {
    let isCurrent = true
    const load = async () => {
      const id = attemptId ?? (await axios.get('/quizzes/attempts/me')).data.data.find((item: any) => item.quizId?._id === quizId)?._id
      if (!id) return setProblem('You have not taken this quiz yet.')
      const found: Attempt = (await axios.get(`/quizzes/attempts/${id}`)).data.data
      if (!isCurrent) return
      setAttempt(found)
      if (found.results.some(item => item.canBeMarked)) mark(id)
    }
    load().catch(error => { if (isCurrent) setProblem(getErrorMessage(error, 'Could not load your result. Please reload the page.')) })
    return () => { isCurrent = false }
  }, [quizId, attemptId])

  if (!attempt) return <p className={problem ? 'ax-notice' : 'ax-soft'}>{problem ?? 'Loading your result…'}</p>
  const right = attempt.results.filter(item => item.isCorrect).length
  const isWaiting = attempt.status !== 'graded'

  const openSource = ({ pdfId, fileId, title, page }: NonNullable<AnswerResult['source']>) => {
    prepareWorkspace({ id: pdfId!, title: title ?? 'PDF', fileId: fileId!, kind: 'material' }, page)
    navigate('/workspace')
  }

  return (
    <>
      <h1>{attempt.title}</h1>
      <section className="ax-panel ax-pickup">
        <div aria-live="polite">
          <strong className="ax-big" style={{ fontSize: 72 }}>{isWaiting ? `${attempt.score}/${attempt.totalMarks}` : `${attempt.percentage}%`}</strong>
          <p>{isMarking ? 'Marks so far. Marking your written answers now, about 10 seconds each…'
            : isWaiting ? 'Marks so far. Your written answers still need marking.'
              : `${attempt.score} of ${attempt.totalMarks} marks, ${right} of ${attempt.results.length} fully correct, in ${clock(attempt.timeSpent)}.`}</p>
        </div>
        <div className="ax-row">
          {!isMarking && attempt.results.some(item => item.canBeMarked) && <button type="button" className="ax-btn ax-btn-main" onClick={() => mark(attempt._id)}>Mark my answers</button>}
          <Link to="/roadmap" className="ax-btn">My roadmap</Link>
          <Link to="/quiz" className="ax-btn">Back to quizzes</Link>
        </div>
      </section>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      <section>
        <h2 style={{ marginBottom: 16 }}>Your answers</h2>
        <div className="ax-list">
          {attempt.results.map((item, index) => (
            <div key={item.questionId} className={`ax-step ${item.isCorrect ? 'done' : ''}`} style={{ alignItems: 'start' }}>
              <b aria-hidden="true">{index + 1}</b>
              <div style={{ display: 'grid', gap: 10 }}>
                <h3><MathText>{item.question ?? 'This question was deleted'}</MathText></h3>
                <p style={{ whiteSpace: 'pre-wrap' }}>Your answer: <MathText>{show(item.userAnswer)}</MathText></p>
                {item.points && (
                  <ul className="ax-points">
                    {item.points.map(point => (
                      <li key={point.name} className={point.status}><strong>{point.name}</strong><span>{STATUS[point.status]}</span><b>{point.marks}/{point.maxMarks}</b><p className="ax-soft"><MathText>{point.comment}</MathText></p></li>
                    ))}
                  </ul>
                )}
                {item.feedback && <p>{item.feedback}</p>}
                {item.confidence === 'low' && <p className="ax-notice">These marks are a guide and I am less sure about them. Compare your answer with the model answer.</p>}
                {item.isCorrect !== true && item.correctAnswer !== undefined && <p><strong>{item.type === 'essay' ? 'Model answer' : 'Correct answer'}: <MathText>{show(item.correctAnswer)}</MathText></strong></p>}
                {item.explanation && item.type !== 'essay' && <p className="ax-soft"><MathText>{item.explanation}</MathText></p>}
                {item.source?.pdfId && item.source.fileId && <button type="button" className="ax-cite" style={{ justifySelf: 'start' }} onClick={() => openSource(item.source!)}>{item.source.title}, page {item.source.page}</button>}
              </div>
              <strong>{item.isCorrect === null ? 'To be marked' : `${item.marks}/${item.maxMarks}`}</strong>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

export default QuizResults
