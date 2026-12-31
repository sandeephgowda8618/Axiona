import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import SimpleRoadmapWizard from '../components/SimpleRoadmapWizard'
import { Icon } from '../components/ui'
import { API_BASE_URL } from '../config/api'
import { useAuth } from '../contexts/AuthContext'
import { StudyItem, StudySummary, getStudySummary, localDay, placeName } from '../services/activity'
import { apiService } from '../services/api'
import { prepareWorkspace, saveBlob } from '../services/files'
import { authFetch } from '../services/session'

interface Phase { phase_id: number; phase_title: string; learning_objectives?: string[]; estimated_duration_hours?: number }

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
  const { user, updateRoadmapCompleted } = useAuth()
  const [summary, setSummary] = useState<StudySummary | null>(null)
  const [roadmap, setRoadmap] = useState<any>(null)
  const [done, setDone] = useState<number[]>([])
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [wizard, setWizard] = useState(false)

  const show = (found: any) => {
    setRoadmap(found)
    setDone(found?.progress_data?.completedPhases ?? [])
  }

  useEffect(() => {
    if (!user) return
    Promise.all([getStudySummary(), apiService.getUserRoadmap(user.id)])
      .then(([progress, found]) => { setSummary(progress); show(found) })
      .catch(error => {
        console.error('Could not load the home page:', error)
        setProblem('Could not load your progress. Check that the server is running, then reload the page.')
      })
      .finally(() => setLoaded(true))
  }, [user?.id])

  if (!user) return null
  const phases: Phase[] = roadmap?.phases ?? roadmap?.generated_roadmap?.phases ?? []
  const finished = phases.filter(phase => done.includes(phase.phase_id)).length
  const next = phases.findIndex(phase => !done.includes(phase.phase_id))
  const name = (phase: Phase) => phase.phase_title.replace(/^Phase \d+:\s*/i, '')

  const finish = async (phase: Phase) => {
    const completedPhases = [...done, phase.phase_id]
    try {
      const response = await authFetch(`${API_BASE_URL}/pipeline/roadmap/${user.id}/progress`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ progress: { completedPhases } })
      })
      if (!response.ok) throw new Error(String(response.status))
      setDone(completedPhases)
      setProblem(null)
    } catch (error) {
      console.error('Could not save the roadmap step:', error)
      setProblem('That step did not save. Please try again.')
    }
  }

  const exportProgress = () => saveBlob(
    new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      name: user.fullName,
      ...summary,
      roadmap: phases.map(phase => ({ step: name(phase), finished: done.includes(phase.phase_id) }))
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
            <h2>Your roadmap</h2>
            {phases.length > 0 && <span className="ax-soft">{finished} of {phases.length} finished</span>}
          </div>
          {phases.length === 0 ? (
            <div className="ax-box ax-between">
              <p>Tell Axiona what you want to learn and how much time you have. It plans the steps from your course materials.</p>
              <button type="button" className="ax-btn ax-btn-main" onClick={() => setWizard(true)}>Create my roadmap</button>
            </div>
          ) : (
            <div className="ax-list">
              {phases.map((phase, index) => {
                const state = done.includes(phase.phase_id) ? 'done' : index === next ? 'now' : 'locked'
                const search = `/study-materials?q=${encodeURIComponent(name(phase))}`
                return (
                  <div key={phase.phase_id} className={`ax-step ${state}`}>
                    <b aria-hidden="true">{index + 1}</b>
                    <div>
                      <h3>{name(phase)}</h3>
                      <p className="ax-soft">{state === 'locked'
                        ? `Opens when you finish step ${index}`
                        : [phase.learning_objectives?.[0], phase.estimated_duration_hours && `about ${phase.estimated_duration_hours} hours`].filter(Boolean).join(', ')}</p>
                    </div>
                    {state === 'locked'
                      ? <span className="ax-locked"><Icon name="lock" size={18} />Locked</span>
                      : state === 'done'
                        ? <Link to={search} className="ax-btn">Review</Link>
                        : <span className="ax-row"><button type="button" className="ax-btn" onClick={() => finish(phase)}>Mark as done</button><Link to={search} className="ax-btn ax-btn-main">Continue</Link></span>}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}
      {wizard && (
        <SimpleRoadmapWizard
          onComplete={(created: any) => { show(created); setWizard(false); updateRoadmapCompleted(true); apiService.getUserRoadmap(user.id).then(show).catch(() => undefined) }}
          onCancel={() => setWizard(false)}
        />
      )}
    </>
  )
}

export default HomePage
