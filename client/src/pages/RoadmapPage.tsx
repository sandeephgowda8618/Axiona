import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getErrorMessage } from '../api/studyAI'
import RoadmapForm from '../components/RoadmapForm'
import { Icon } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { prepareWorkspace } from '../services/files'
import { Lecture, PlanUnit, Roadmap, getRoadmap, hoursName, markLectures, weekName } from '../services/roadmap'

/** What the quiz maker starts with */
export interface QuizOn { course: string; units: number[]; isLevelCheck?: boolean }

const LEVEL = (known: number) => (known >= 75 ? 'You know this well' : known >= 40 ? 'You know part of this' : 'Still to learn')

const RoadmapPage: React.FC = () => {
  const navigate = useNavigate()
  const { updateRoadmapCompleted } = useAuth()
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    getRoadmap().then(setRoadmap)
      .catch(error => setProblem(getErrorMessage(error, 'Could not load your roadmap. Check that the server is running, then reload the page.')))
      .finally(() => setIsLoaded(true))
  }, [])

  if (!isLoaded) return <p className="ax-soft">Loading your roadmap…</p>
  if (isEditing || (!roadmap && !problem)) {
    return <RoadmapForm current={roadmap} cancelLabel={roadmap ? 'Cancel' : 'Back to Home'}
      onSaved={saved => { setRoadmap(saved); setIsEditing(false); updateRoadmapCompleted(true); window.scrollTo(0, 0) }}
      onCancel={() => (roadmap ? setIsEditing(false) : navigate('/dashboard'))} />
  }
  if (!roadmap) return <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>

  const mark = async (lectures: Lecture[], isDone: boolean) => {
    setProblem(null)
    try {
      setRoadmap(await markLectures(lectures.map(({ id }) => id), isDone))
    } catch (error) {
      setProblem(getErrorMessage(error, 'That did not save. Please try again.'))
    }
  }
  const open = (lecture: Lecture, page = 1) => {
    prepareWorkspace({ id: lecture.id, title: lecture.fullTitle, fileId: lecture.fileId, kind: 'material', pages: lecture.pages }, page)
    navigate('/workspace')
  }
  const quiz = (units: number[], isLevelCheck = false) =>
    navigate('/quiz/new', { state: { course: roadmap.course.code, units, isLevelCheck } satisfies QuizOn })

  const isMeasured = roadmap.units.some(({ source }) => source === 'quiz')
  const finished = roadmap.units.filter(({ state }) => state === 'done').length

  const describe = ({ state, needsReview, hours, week, known, source, answers }: PlanUnit) => [
    state === 'done' ? 'Finished' : `${hoursName(hours)}, ${weekName(week!)}`,
    needsReview ? 'go over it again, your quiz results are low' : null,
    source === 'quiz' ? `${known}% in your last ${answers > 12 ? 12 : answers} quiz answers` : LEVEL(known).toLowerCase() + ', by your own rating'
  ].filter(Boolean).join(' · ')

  return (
    <>
      <div className="ax-between">
        <h1>{roadmap.course.name}</h1>
        <button type="button" className="ax-btn" onClick={() => setIsEditing(true)}><Icon name="edit" size={18} />Change</button>
      </div>
      <section className="ax-panel ax-pickup">
        <div>
          <h2>{roadmap.hoursLeft ? `${hoursName(roadmap.hoursLeft)} left, about ${roadmap.weeksLeft} ${roadmap.weeksLeft === 1 ? 'week' : 'weeks'}` : 'You finished your roadmap'}</h2>
          <p>{finished} of {roadmap.units.length} units finished, at {hoursName(roadmap.hoursPerWeek)} a week.{' '}
            {roadmap.isOnTime === true && `You will be done before ${new Date(`${roadmap.deadline}T12:00`).toLocaleDateString()}.`}</p>
        </div>
        {!isMeasured && <button type="button" className="ax-btn ax-btn-main" onClick={() => quiz(roadmap.units.map(({ unit }) => unit), true)}>Check my level</button>}
      </section>
      {!isMeasured && <p className="ax-soft">The times use your own rating so far. A short quiz across the units makes them fit you better.</p>}
      {roadmap.isOnTime === false && (
        <p className="ax-notice ax-notice-bad">{roadmap.hoursPerWeekNeeded
          ? `This does not fit before ${new Date(`${roadmap.deadline}T12:00`).toLocaleDateString()}. You need about ${roadmap.hoursPerWeekNeeded} hours a week, or fewer units.`
          : 'Your date has passed. Choose a new one to plan the rest.'}</p>
      )}
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      <section className="ax-list">
        {roadmap.units.map(unit => {
          const left = unit.lectures.filter(lecture => !lecture.isDone)
          return (
            <div key={unit.unit} className={`ax-step ${unit.state === 'later' ? '' : unit.state}`} style={{ alignItems: 'start' }}>
              <b aria-hidden="true">{unit.unit}</b>
              <div style={{ display: 'grid', gap: 12 }}>
                <div><h3>{unit.title}</h3><p className="ax-soft">{describe(unit)}</p></div>
                {unit.weak.length > 0 && (
                  <p>Go over: {unit.weak.map(({ topic, pdfId, page }, index) => {
                    const lecture = unit.lectures.find(({ id }) => id === pdfId)
                    return <React.Fragment key={topic}>{index > 0 && ', '}{lecture ? <button type="button" className="ax-cite" onClick={() => open(lecture, page)}>{topic}</button> : topic}</React.Fragment>
                  })}</p>
                )}
                <details className="ax-lectures" open={unit.state === 'now'}>
                  <summary>{unit.lectures.length - left.length} of {unit.lectures.length} lectures read</summary>
                  <ul>
                    {unit.lectures.map(lecture => (
                      <li key={lecture.id}>
                        <input type="checkbox" checked={lecture.isDone} aria-label={`${lecture.title} is read`} onChange={event => mark([lecture], event.target.checked)} />
                        <button type="button" onClick={() => open(lecture)}>{lecture.title}</button>
                        <span className="ax-soft">{lecture.pages ? `${lecture.pages} ${lecture.pages === 1 ? 'page' : 'pages'}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                  {left.length > 1 && <button type="button" className="ax-btn" onClick={() => mark(left, true)}>Mark all as read</button>}
                </details>
              </div>
              <span className="ax-row">
                <button type="button" className="ax-btn" onClick={() => quiz([unit.unit])}><Icon name="quiz" size={18} />Quiz</button>
                {left.length > 0 && <button type="button" className={`ax-btn ${unit.state === 'now' ? 'ax-btn-main' : ''}`} onClick={() => open(left[0])}>{left.length === unit.lectures.length ? 'Start' : 'Continue'}</button>}
              </span>
            </div>
          )
        })}
      </section>
      {roadmap.videos.length > 0 && (
        <section>
          <h2 style={{ marginBottom: 12 }}>Videos that help</h2>
          <ul className="ax-lectures">{roadmap.videos.map(video => <li key={video.id}><Icon name="play" /><Link to={`/video/${video.id}`}>{video.title}</Link><span className="ax-soft">{video.channel}</span></li>)}</ul>
        </section>
      )}
    </>
  )
}

export default RoadmapPage
