import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from '../api/axios'
import { quizzesAPI } from '../api/studyAI'
import { Icon, Select } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { clearQuizSession, unfinishedQuiz } from '../services/quizSession'

interface QuizRow { _id: string; title: string; subject: string; difficulty: string; totalQuestions: number; maxMarks: number; duration: number; isTimeLimited?: boolean; retakeAllowed: boolean; maxAttempts: number; isPrivate?: boolean }
interface Attempt { quizId: { _id: string } | null; score: number; totalMarks: number; status: string }

const QuizSelection: React.FC = () => {
  const { user } = useAuth()
  const [quizzes, setQuizzes] = useState<QuizRow[] | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [subject, setSubject] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([quizzesAPI.getAllQuizzes(1, 100), axios.get('/quizzes/attempts/me')])
      .then(([found, mine]) => { setQuizzes(found.data); setAttempts(mine.data.data) })
      .catch(error => {
        console.error('Could not load the quizzes:', error)
        setProblem('Could not load the quizzes. Check that the server is running, then reload the page.')
      })
  }, [])

  const remove = async (quiz: QuizRow) => {
    if (!window.confirm(`Delete “${quiz.title}”?`)) return
    try {
      await quizzesAPI.deleteQuiz(quiz._id)
      if (user) clearQuizSession(user.id, quiz._id)
      setQuizzes(current => (current ?? []).filter(item => item._id !== quiz._id))
    } catch {
      setProblem('That quiz was not deleted. Please try again.')
    }
  }

  const triesOf = (quiz: QuizRow) => attempts.filter(attempt => attempt.quizId?._id === quiz._id)
  const shown = (quizzes ?? []).filter(quiz =>
    (!subject || quiz.subject === subject) && (!level || quiz.difficulty === level) && (!status || (status === 'taken') === triesOf(quiz).length > 0))
  const unfinished = user && unfinishedQuiz(user.id)
  const minutes = unfinished?.endsAt ? Math.ceil((unfinished.endsAt - Date.now()) / 60000) : null

  return (
    <>
      <div className="ax-between">
        <h1>Quizzes</h1>
        <Link to="/quiz/new" className="ax-btn ax-btn-main"><Icon name="plus" size={18} />Make a quiz</Link>
      </div>
      {unfinished && (
        <section className="ax-panel ax-pickup">
          <div>
            <h2>Finish {unfinished.title}</h2>
            <p>You are on question {unfinished.current + 1} of {unfinished.total}{minutes !== null && `, with ${minutes} min left`}.</p>
          </div>
          <Link to={`/quiz/${unfinished.quizId}`} className="ax-btn ax-btn-main">Resume quiz</Link>
        </section>
      )}
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      {!quizzes && !problem && <p className="ax-soft">Loading quizzes…</p>}
      {quizzes?.length === 0 && <p className="ax-notice">No quizzes yet. Make one from a subject, a PDF or your own notes.</p>}
      {!!quizzes?.length && (
        <>
          <div className="ax-filters" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <Select label="Subject" value={subject} onChange={setSubject} options={[['', 'All subjects'], ...[...new Set(quizzes.map(quiz => quiz.subject))].sort()]} />
            <Select label="Difficulty" value={level} onChange={setLevel} options={[['', 'All levels'], ['Beginner', 'Easy'], ['Intermediate', 'Medium'], ['Advanced', 'Hard']]} />
            <Select label="Status" value={status} onChange={setStatus} options={[['', 'All quizzes'], ['new', 'Not taken'], ['taken', 'Taken']]} />
          </div>
          {shown.length === 0 && <p className="ax-notice">No quizzes match.</p>}
          <div className="ax-list">
            {shown.map(quiz => {
              const tries = triesOf(quiz)
              const last = tries[0]
              const isOver = tries.length >= (quiz.retakeAllowed ? quiz.maxAttempts : 1)
              return (
                <div key={quiz._id} className="ax-quiz-row">
                  <div><h3>{quiz.title}</h3><span className="ax-soft">{quiz.subject}</span></div>
                  <span>{{ Beginner: 'Easy', Intermediate: 'Medium', Advanced: 'Hard' }[quiz.difficulty] ?? quiz.difficulty}</span>
                  <div>
                    {quiz.totalQuestions} questions, {quiz.isTimeLimited === false ? 'no time limit' : `${quiz.duration} min`}
                    <span className="ax-soft" style={{ display: 'block' }}>{quiz.maxMarks} marks{last && (last.status === 'graded' ? `, last score ${last.score}/${last.totalMarks}` : ', waiting for marking')}</span>
                  </div>
                  <div className="ax-row" style={{ flexWrap: 'nowrap', justifyContent: 'end' }}>
                  {last && <Link to={`/quiz/${quiz._id}/results`}>Result</Link>}
                  {isOver
                    ? <span className="ax-soft">No tries left</span>
                    : <Link to={`/quiz/${quiz._id}`} className="ax-btn" aria-label={`${last ? 'Retake' : 'Start'} ${quiz.title}`}>{last ? 'Retake' : 'Start'}</Link>}
                  {quiz.isPrivate && <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label={`Delete ${quiz.title}`} title="Delete" onClick={() => remove(quiz)}><Icon name="trash" size={18} /></button>}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

export default QuizSelection
