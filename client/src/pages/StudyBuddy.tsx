import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from '../api/axios'
import TutorChat from '../components/TutorChat'
import { Icon, Select } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { StudySummary, getStudySummary, placeName } from '../services/activity'
import { prepareWorkspace } from '../services/files'
import { Note, notesAPI } from '../services/notes'
import { Course, TutorSource } from '../services/tutor'
import { useOpenItem } from './HomePage'

const LAST_COURSE = 'axionaTutorCourse'

const StudyBuddy: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const openItem = useOpenItem()
  const [courses, setCourses] = useState<(Course & { semester: number })[]>([])
  const [code, setCode] = useState(() => localStorage.getItem(LAST_COURSE) ?? '')
  const [summary, setSummary] = useState<StudySummary | null>(null)
  const [note, setNote] = useState<Note | null>(null)

  useEffect(() => {
    if (!user) return
    axios.get('/pipeline/curriculum')
      .then(({ data }) => setCourses(data.data.courses))
      .catch(error => console.warn('Could not load the subjects:', error))
    getStudySummary().then(setSummary).catch(error => console.warn('Could not load progress:', error))
    notesAPI.all(user.id).then(notes => setNote(notes[0] ?? null)).catch(error => console.warn('Could not load notes:', error))
  }, [user?.id])

  const choose = (next: string) => {
    setCode(next)
    localStorage.setItem(LAST_COURSE, next)
  }

  const openSource = (source: TutorSource) => {
    if (!source.pdfId || !source.fileId) return
    prepareWorkspace({ id: source.pdfId, title: source.title ?? 'PDF', fileId: source.fileId, kind: 'material' }, source.page)
    navigate('/workspace')
  }

  const course = courses.find(item => item.code === code) ?? null
  const recent = summary?.items.slice(0, 3) ?? []

  return (
    <>
      <div className="ax-between" style={{ alignItems: 'flex-end' }}>
        <h1>Study Buddy</h1>
        <div style={{ flex: '0 1 340px' }}>
          <Select label="Answer from" value={course ? code : ''} onChange={choose}
            options={[['', 'General knowledge'], ...courses.map(item => [item.code, item.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]))]} />
        </div>
      </div>
      <div className="ax-buddy">
        <div className="ax-buddy-chat">
          <TutorChat
            pdfId={null}
            currentPage={1}
            selection={null}
            onClearSelection={() => undefined}
            onOpenSource={openSource}
            fixedCourse={course}
            intro={course
              ? `Ask anything about ${course.name}. I search all its lectures and link the pages I used.`
              : 'Choose a subject to get answers from your lectures, with page links. Without one I answer from general knowledge.'}
          />
        </div>
        <aside className="ax-panel ax-buddy-side">
          <section>
            <h3>Pick up again</h3>
            {recent.length === 0 && <p className="ax-soft">Files you open show up here.</p>}
            {recent.map(item => (
              <button key={item.id} type="button" className="ax-link-row" onClick={() => openItem(item)}>
                <strong>{item.title}</strong><span className="ax-soft">Stopped at {placeName(item.kind, item.position)}</span>
              </button>
            ))}
          </section>
          <section>
            <h3>Last quiz</h3>
            {summary?.lastQuiz ? <strong className="ax-big">{summary.lastQuiz.percentage}%</strong> : <p className="ax-soft">No quiz taken yet.</p>}
          </section>
          <section>
            <h3>{summary?.streak ?? 0}-day streak</h3>
            <span className="ax-dots" aria-hidden="true">
              {Array.from({ length: 14 }, (_, index) => <i key={index} className={index < (summary?.streak ?? 0) ? 'on' : ''} />)}
            </span>
          </section>
          <section>
            <h3>Latest note</h3>
            <p className={note ? 'ax-clamp' : 'ax-soft'}>{note?.content ?? 'Notes you write in the Workspace show up here.'}</p>
            <Link to="/my-rack" className="ax-btn"><Icon name="rack" size={18} />Open My Rack</Link>
          </section>
        </aside>
      </div>
    </>
  )
}

export default StudyBuddy
