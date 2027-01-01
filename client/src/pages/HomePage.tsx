import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { StudyItem, StudySummary, getStudySummary, localDay, placeName } from '../services/activity'
import { prepareWorkspace, saveBlob } from '../services/files'
import { Roadmap, getRoadmap, hoursName, weekName } from '../services/roadmap'

const greeting = () => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

const duration = (seconds: number) => {
  const minutes = Math.round(seconds / 60)
  if (minutes >= 60) return `${Math.round(minutes / 6) / 10}h`
  return minutes ? `${minutes}m` : seconds ? '<1m' : '0'
}

/** Opens the item where the student stopped */
export const useOpenItem = () => {
  const navigate = useNavigate()
  return (item: StudyItem) => {
    if (item.kind === 'video' || item.kind === 'playlist') return navigate(`/video/${item.id}`)
    if (!item.fileId) return navigate('/study-materials')
    prepareWorkspace({ id: item.id, title: item.title, fileId: item.fileId, kind: item.kind, pages: item.total }, item.position)
    navigate('/workspace')
  }
}

const PickUp: React.FC<{ item?: StudyItem }> = ({ item }) => {
  const open = useOpenItem()
  const watched = item?.kind === 'video' || item?.kind === 'playlist'
  return (
    <section className="ax-panel ax-pickup">
      <div>
        <h2>{item ? `Pick up at ${item.title}` : 'Pick your first lecture'}</h2>
        <p>{item
          ? `You stopped at ${placeName(item.kind, item.position)}${item.total ? ` of ${item.kind === 'video' ? placeName('video', item.total) : item.total}` : ''}.`
          : 'Open a PDF or a video and Axiona keeps your place for next time.'}</p>
      </div>
      {item
        ? <button type="button" className="ax-btn ax-btn-main" onClick={() => open(item)}><Icon name={watched ? 'play' : 'file'} />{watched ? 'Continue watching' : 'Continue reading'}</button>
        : <Link to="/study-materials" className="ax-btn ax-btn-main">Open study materials</Link>}
    </section>
  )
}

const Week: React.FC<{ summary: StudySummary }> = ({ summary }) => {
  const total = summary.week.reduce((sum, { seconds }) => sum + seconds, 0)
  const most = Math.max(...summary.week.map(({ seconds }) => seconds), 3600)
  const totals: [string | number, string][] = [
    [summary.items.length, summary.items.length === 1 ? 'file opened' : 'files opened'],
    [summary.streak, 'day streak'],
    [summary.notes, summary.notes === 1 ? 'note' : 'notes'],
    [summary.lastQuiz ? `${summary.lastQuiz.percentage}%` : '–', summary.lastQuiz ? 'last quiz' : 'no quiz yet']
  ]
  return (
    <section className="ax-week">
      <div>
        <div className="ax-between"><h2>This week</h2><span className="ax-soft">{total ? `${duration(total)} studied` : 'Nothing studied yet'}</span></div>
        <ul className="ax-chart" aria-label="Study time per day">
          {summary.week.map(({ day, seconds }) => (
            <li key={day}>
              <div>{duration(seconds)}<i className={seconds ? '' : 'zero'} style={{ height: Math.round((seconds / most) * 124) }} /></div>
              <span className="ax-soft">{new Date(`${day}T12:00`).toLocaleDateString('en', { weekday: 'short' })}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="ax-totals">
        {totals.map(([value, label]) => <div key={label}><strong>{value}</strong><span className="ax-soft">{label}</span></div>)}
      </div>
    </section>
  )
}

const HomePage: React.FC = () => {
  const { user } = useAuth()
  const [summary, setSummary] = useState<StudySummary | null>(null)
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    Promise.all([getStudySummary(), getRoadmap()])
      .then(([progress, found]) => { setSummary(progress); setRoadmap(found) })
      .catch(error => {
        console.error('Could not load the home page:', error)
        setProblem('Could not load your progress. Check that the server is running, then reload the page.')
      })
      .finally(() => setLoaded(true))
  }, [user?.id])

  if (!user) return null
  const units = roadmap?.units ?? []

  const exportProgress = () => saveBlob(
    new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      name: user.fullName,
      ...summary,
      roadmap: units.map(({ unit, title, state }) => ({ unit, title, finished: state === 'done' }))
    }, null, 2)], { type: 'application/json' }),
    `axiona-progress-${localDay()}.json`
  )

  return (
    <>
      <div className="ax-between">
        <h1>{greeting()}, {user.fullName.split(' ')[0]}</h1>
        <button type="button" className="ax-btn" disabled={!summary} onClick={exportProgress}><Icon name="download" size={18} />Export progress</button>
      </div>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      {!loaded && <p className="ax-soft">Loading your progress…</p>}
      {summary && <><PickUp item={summary.items[0]} /><Week summary={summary} /></>}

      {loaded && !problem && (
        <section>
          <div className="ax-between" style={{ marginBottom: 16 }}>
            <h2>{roadmap ? `Your roadmap: ${roadmap.course.name}` : 'Your roadmap'}</h2>
            {roadmap && <span className="ax-soft">{units.filter(({ state }) => state === 'done').length} of {units.length} units finished{roadmap.hoursLeft > 0 && `, ${hoursName(roadmap.hoursLeft)} left`}</span>}
          </div>
          {!roadmap ? (
            <div className="ax-box ax-between">
              <p>Choose what you want to learn and how much time you have. Axiona plans the weeks from your real lectures.</p>
              <Link to="/roadmap" className="ax-btn ax-btn-main">Create my roadmap</Link>
            </div>
          ) : (
            <div className="ax-list">
              {units.map(unit => (
                <div key={unit.unit} className={`ax-step ${unit.state === 'later' ? '' : unit.state}`}>
                  <b aria-hidden="true">{unit.unit}</b>
                  <div>
                    <h3>{unit.title}</h3>
                    <p className="ax-soft">{unit.state === 'done' ? 'Finished' : `${hoursName(unit.hours)}, ${weekName(unit.week!)}${unit.needsReview ? ', go over it again' : ''}`}</p>
                  </div>
                  <Link to="/roadmap" className={`ax-btn ${unit.state === 'now' ? 'ax-btn-main' : ''}`}>{unit.state === 'now' ? 'Continue' : 'Open'}</Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  )
}

export default HomePage
