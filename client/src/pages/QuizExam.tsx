import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import MathText from '../components/MathText'
import { getErrorMessage, quizzesAPI } from '../api/studyAI'
import { Icon } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { clock } from '../services/activity'
import { QuizSession, clearQuizSession, readQuizSession, saveQuizSession } from '../services/quizSession'
import '../styles/axiona.css'

interface ExamQuestion { id: string; question: string; type: string; options: string[]; marks: number; difficulty: string }
interface ExamQuiz { id: string; title: string; duration: number; isTimeLimited?: boolean; questions: ExamQuestion[] }

const isAnswered = (answer: unknown) => (Array.isArray(answer) ? answer.length > 0 : answer !== undefined && answer !== null && String(answer).trim() !== '')

const AnswerInput: React.FC<{ question: ExamQuestion; answer: unknown; onChange: (answer: unknown) => void }> = ({ question, answer, onChange }) => {
  if (question.type === 'essay') return <textarea className="ax-input" rows={9} aria-label="Your answer" placeholder="Write your answer" value={String(answer ?? '')} onChange={event => onChange(event.target.value)} />
  if (question.type === 'numerical') return <input className="ax-input" style={{ maxWidth: 260 }} inputMode="decimal" aria-label="Your answer" placeholder="Type a number" value={String(answer ?? '')} onChange={event => onChange(event.target.value)} />
  const many = question.type === 'multiple-choice'
  const chosen = ([] as unknown[]).concat(answer ?? [])
  const options = question.options.length ? question.options : ['True', 'False']
  return (
    <fieldset className="ax-options">
      <legend className="ax-soft">{many ? 'Choose every correct answer' : 'Choose one answer'}</legend>
      {options.map((option, index) => {
        const isOn = chosen.includes(option)
        return (
          <label key={option} className={isOn ? 'on' : ''}>
            <input type={many ? 'checkbox' : 'radio'} name={question.id} checked={isOn}
              onChange={() => onChange(many ? (isOn ? chosen.filter(item => item !== option) : [...chosen, option]) : option)} />
            <b aria-hidden="true">{String.fromCharCode(65 + index)}</b><span><MathText>{option}</MathText></span>
          </label>
        )
      })}
    </fieldset>
  )
}

const QuizExam: React.FC = () => {
  const { quizId = '' } = useParams<{ quizId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [quiz, setQuiz] = useState<ExamQuiz | null>(null)
  const [session, setSession] = useState<QuizSession | null>(null)
  const [now, setNow] = useState(Date.now())
  const [showRough, setShowRough] = useState(false)
  const [asking, setAsking] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const sent = useRef(false)

  useEffect(() => {
    if (!user) return
    quizzesAPI.getQuizQuestions(quizId).then(({ data }) => {
      const found = data as unknown as ExamQuiz
      setQuiz(found)
      setSession(readQuizSession(user.id, quizId) ?? {
        title: found.title, startedAt: Date.now(), endsAt: found.isTimeLimited === false ? null : Date.now() + found.duration * 60_000,
        current: 0, total: found.questions.length, answers: {}, marked: [], visited: [found.questions[0].id], rough: ''
      })
    }).catch(error => setProblem(getErrorMessage(error, 'Could not load this quiz.')))
  }, [quizId, user?.id])

  useEffect(() => {
    if (user && session && !sent.current) saveQuizSession(user.id, quizId, session)
  }, [session])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])

  const left = session?.endsAt ? Math.max(0, Math.ceil((session.endsAt - Math.max(now, session.startedAt)) / 1000)) : null

  const submit = async () => {
    if (!quiz || !session || !user || sent.current) return
    sent.current = true
    setSending(true)
    setProblem(null)
    try {
      const { data } = await quizzesAPI.submitQuiz(quizId, session.answers, Math.round((Date.now() - session.startedAt) / 1000))
      clearQuizSession(user.id, quizId)
      navigate(`/quiz/${quizId}/results?attempt=${data.attemptId}`, { replace: true })
    } catch (error) {
      sent.current = false
      setSending(false)
      setProblem(`Your quiz was not submitted: ${getErrorMessage(error, 'the server did not answer.')} Your answers are still saved here.`)
    }
  }

  const timeUp = left === 0
  useEffect(() => {
    if (timeUp) submit()
  }, [timeUp])

  if (!quiz || !session) {
    return (
      <div className="ax" style={{ flexDirection: 'column', padding: 40, gap: 20 }}>
        {problem ? <><p role="alert" className="ax-notice ax-notice-bad">{problem}</p><Link to="/quiz">Back to quizzes</Link></> : <p className="ax-soft">Loading the quiz…</p>}
      </div>
    )
  }

  const { questions } = quiz
  const question = questions[session.current]
  const change = (changes: Partial<QuizSession>) => setSession(current => current && { ...current, ...changes })
  const go = (index: number) => {
    change({ current: index, visited: [...new Set([...session.visited, questions[index].id])] })
    setAsking(false)
  }
  const isMarked = session.marked.includes(question.id)
  const stateOf = ({ id }: ExamQuestion) =>
    session.marked.includes(id) ? 'marked' : isAnswered(session.answers[id]) ? 'answered' : session.visited.includes(id) ? 'open' : 'unseen'
  const NAMES = { answered: 'Answered', marked: 'Marked for review', open: 'Not answered', unseen: 'Not visited' }
  const count = (state: string) => questions.filter(item => stateOf(item) === state).length
  const blank = questions.filter(item => !isAnswered(session.answers[item.id])).length
  const isLast = session.current === questions.length - 1

  return (
    <div className="ax ax-exam">
      <header>
        <div><h1>{quiz.title}</h1><span className="ax-soft">Question {session.current + 1} of {questions.length}</span></div>
        <div className="ax-row" style={{ gap: 20 }}>
          {left !== null && <time className={left < 60 ? 'ax-notice-bad' : ''} aria-label="Time left">{clock(left)}</time>}
          <button type="button" className="ax-btn" disabled={sending} onClick={() => setAsking(true)}>Submit quiz</button>
        </div>
      </header>
      <div className="ax-exam-body">
        <main>
          <div>
            {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
            {asking && (
              <section className="ax-panel ax-pickup" role="alertdialog" aria-label="Submit quiz">
                <div><h2>Submit now?</h2><p>{blank ? `${blank} ${blank === 1 ? 'question has' : 'questions have'} no answer.` : 'You answered every question.'}</p></div>
                <div className="ax-row">
                  <button type="button" className="ax-btn ax-btn-main" disabled={sending} onClick={submit}>{sending ? 'Submitting…' : 'Submit'}</button>
                  <button type="button" className="ax-btn" onClick={() => setAsking(false)}>Keep going</button>
                </div>
              </section>
            )}
            <p className="ax-exam-question"><MathText>{question.question}</MathText></p>
            <AnswerInput key={question.id} question={question} answer={session.answers[question.id]} onChange={answer => change({ answers: { ...session.answers, [question.id]: answer } })} />
            {showRough && (
              <div className="ax-field"><label htmlFor="rough">Rough sheet (not marked)</label><textarea id="rough" className="ax-input" rows={6} value={session.rough} onChange={event => change({ rough: event.target.value })} /></div>
            )}
            <div className="ax-between">
              <div className="ax-row">
                <button type="button" className="ax-btn" disabled={session.current === 0} onClick={() => go(session.current - 1)}><Icon name="left" size={18} />Previous</button>
                <button type="button" className="ax-btn" aria-pressed={showRough} onClick={() => setShowRough(!showRough)}><Icon name="edit" size={18} />Rough sheet</button>
              </div>
              <div className="ax-row">
                <button type="button" className={`ax-btn ax-mark ${isMarked ? 'on' : ''}`} aria-pressed={isMarked}
                  onClick={() => change({ marked: isMarked ? session.marked.filter(id => id !== question.id) : [...session.marked, question.id] })}>{isMarked ? 'Marked for review' : 'Mark for review'}</button>
                <button type="button" className="ax-btn ax-btn-main" onClick={() => (isLast ? setAsking(true) : go(session.current + 1))}>{isLast ? 'Finish' : 'Save and next'}</button>
              </div>
            </div>
          </div>
        </main>
        <aside aria-label="All questions">
          <h2 style={{ fontSize: 26 }}>All questions</h2>
          <div className="ax-palette">
            {questions.map((item, index) => (
              <button key={item.id} type="button" className={`${stateOf(item)} ${index === session.current ? 'here' : ''}`} aria-current={index === session.current}
                aria-label={`Question ${index + 1}, ${NAMES[stateOf(item)].toLowerCase()}`} onClick={() => go(index)}>{index + 1}</button>
            ))}
          </div>
          <ul className="ax-legend">
            {(Object.keys(NAMES) as (keyof typeof NAMES)[]).map(state => <li key={state}><i className={state} />{NAMES[state]}<strong>{count(state)}</strong></li>)}
          </ul>
        </aside>
      </div>
    </div>
  )
}

export default QuizExam
