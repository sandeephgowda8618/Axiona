import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Menu, Pause, Play, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import type { Tour } from '../landing3d/tour'
import '../styles/student-landing.css'

const CHAPTERS = [
  { name: 'Roadmap', title: 'See exactly what is left to study', text: 'Your roadmap lists the materials for each week. Open them, and the week fills up.' },
  { name: 'Study materials', title: 'Your whole semester on one rack', text: 'Slides and notes by subject and unit, with reference books beside them.' },
  { name: 'Lectures and notes', title: 'Notes that stay with the moment', text: 'Write while you watch. Each note keeps its place in the video.' },
  { name: 'AI tutor', title: 'Ask a question, get the page', text: 'The tutor answers from your PDFs and links the pages it used.' },
  { name: 'Study rooms', title: 'Study together in the browser', text: 'Share a room ID and start. There is nothing to install.' },
  { name: 'Progress', title: 'Climb it one week at a time', text: 'Finish the materials for this week and the next week opens.' }
]

const NAV = [
  { to: '/study-materials', label: 'Study materials' },
  { to: '/tutorial-hub', label: 'Tutorial Hub' },
  { to: '/library', label: 'Library' },
  { to: '/conference', label: 'Study rooms' }
]

const PLACES = [
  { to: '/study-materials', title: 'Study materials', text: 'Slides and notes for every subject, unit by unit' },
  { to: '/library', title: 'Library', text: 'Reference books you can read in the browser' },
  { to: '/tutorial-hub', title: 'Tutorial Hub', text: 'Video lectures, sorted by topic, with your saved ones beside them' },
  { to: '/quiz', title: 'Quizzes', text: 'Timed practice with your results at the end' },
  { to: '/my-rack', title: 'My Rack', text: 'Everything you saved, in one place' },
  { to: '/conference', title: 'Study rooms', text: 'Video calls with a room ID and an optional password' }
]

const SAMPLE_WEEKS = [5, 5, 3, 0]
const PER_WEEK = 5

const Logo = () => (
  <Link className="sl-logo" to="/"><span aria-hidden="true">A</span>Axiona</Link>
)

// A sample roadmap: click a bubble to fill it
const TryIt: React.FC = () => {
  const [filled, setFilled] = useState(() => SAMPLE_WEEKS.map(done => Array.from({ length: PER_WEEK }, (_, i) => i < done)))
  const total = filled.flat().filter(Boolean).length
  const toggle = (week: number, item: number) =>
    setFilled(weeks => weeks.map((row, w) => (w === week ? row.map((on, i) => (i === item ? !on : on)) : row)))

  return (
    <div className="sl-card">
      <div className="sl-card-head">
        <h3>Sample roadmap</h3>
        <span aria-live="polite">{total} of {SAMPLE_WEEKS.length * PER_WEEK} done</span>
      </div>
      {filled.map((row, week) => (
        <div className="sl-row" key={week}>
          <span>Week {week + 1}</span>
          <span>
            {row.map((on, item) => (
              <button key={item} type="button" aria-pressed={on} aria-label={`Week ${week + 1}, material ${item + 1}`} onClick={() => toggle(week, item)}>
                {item + 1}
              </button>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

const StudentLanding: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth()
  const [scene, setScene] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [status, setStatus] = useState<'loading' | 'ready' | 'off'>('loading')
  const [moving, setMoving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const dots = useRef<HTMLDivElement>(null)
  const tour = useRef<Tour | null>(null)
  const latest = useRef({ scene, playing })
  latest.current = { scene, playing }

  // three.js is large, so it loads after the page's own text is on screen
  useEffect(() => {
    const loading = new AbortController()
    let mine: Tour | null = null
    import('../landing3d/tour')
      .then(({ createTour }) => loading.signal.aborted ? null : createTour({
        canvas: canvas.current!,
        veil: veil.current!,
        first: latest.current.scene,
        paused: !latest.current.playing,
        signal: loading.signal,
        on: {
          scene: setScene,
          progress: value => dots.current?.style.setProperty('--p', String(value)),
          moving: setMoving,
          playing: setPlaying,
          failed: () => setStatus('off')
        }
      }))
      .then(created => {
        if (!created) return
        if (loading.signal.aborted) return created.release()
        mine = tour.current = created
        // The visitor may have used the controls while it loaded
        if (latest.current.scene !== 0) created.go(latest.current.scene)
        created.setPlaying(latest.current.playing)
        setStatus('ready')
      })
      .catch(error => {
        if (loading.signal.aborted) return
        console.warn('The 3D tour is off:', error)
        setStatus('off')
      })
    return () => {
      loading.abort()
      mine?.release()
      tour.current = null
    }
  }, [])

  const go = (index: number) => {
    const next = (index + CHAPTERS.length) % CHAPTERS.length
    if (tour.current && status === 'ready') tour.current.go(next)
    else setScene(next)
  }

  const togglePlaying = () => {
    tour.current?.setPlaying(!playing)
    setPlaying(!playing)
  }

  const onControlKey = (event: React.KeyboardEvent) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    go(scene + step)
    dots.current?.querySelectorAll('button')[(scene + step + CHAPTERS.length) % CHAPTERS.length]?.focus()
  }

  const start = isAuthenticated ? { to: '/dashboard', label: 'Go to dashboard' } : { to: '/login', label: 'Start studying' }
  const account = isAuthenticated
    ? <button type="button" className="sl-btn sl-btn-plain" onClick={logout}>Log out</button>
    : <Link className="sl-btn" to="/login">Log in</Link>

  return (
    <div className="sl">
      <section className={`sl-stage sl-${status} ${moving ? 'sl-moving' : ''}`} data-scene={scene} aria-label="Tour of Axiona">
        <canvas ref={canvas} role="img" aria-label="Animated 3D student who runs through a classroom, library, bedroom, garden, cafe and hilltop, showing one Axiona feature in each" />
        <div ref={veil} className="sl-veil" aria-hidden="true" />

        <header>
          <Logo />
          <nav aria-label="Main" id="sl-menu" className={menuOpen ? 'sl-open' : ''}>
            {NAV.map(item => <Link key={item.to} to={item.to}>{item.label}</Link>)}
            {isAuthenticated && <Link to="/my-rack">My Rack</Link>}
            {isAuthenticated && <Link to="/profile">{user?.fullName || 'Profile'}</Link>}
          </nav>
          <div className="sl-account">
            {account}
            <button type="button" className="sl-menu-button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="sl-menu" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
        </header>

        <div className="sl-text">
          <div className="sl-stack">
            {CHAPTERS.map((chapter, index) => {
              const Heading = index === 0 ? 'h1' : 'h2'
              return (
                <div key={chapter.name} className={`sl-chapter ${index === scene ? 'sl-on' : ''}`} aria-hidden={index !== scene}>
                  <Heading>{chapter.title}</Heading>
                  <p>{chapter.text}</p>
                </div>
              )
            })}
          </div>
          <Link className="sl-btn sl-btn-big" to={start.to}>{start.label}</Link>
        </div>

        <div className="sl-controls" role="group" aria-label="Tour controls" onKeyDown={onControlKey}>
          {status !== 'off' && (
            <button type="button" className="sl-play" aria-label={playing ? 'Pause the tour' : 'Play the tour'} onClick={togglePlaying}>
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
          )}
          <div ref={dots} className="sl-dots">
            {CHAPTERS.map((chapter, index) => (
              <button key={chapter.name} type="button" aria-label={chapter.name} aria-current={index === scene} onClick={() => go(index)}>{index + 1}</button>
            ))}
          </div>
        </div>
      </section>

      <main>
        <section className="sl-wrap">
          <h2>Everything for the semester, in one app</h2>
          <ul className="sl-places">
            {PLACES.map(place => (
              <li key={place.to}><Link to={place.to}><b>{place.title}</b><span>{place.text}</span></Link></li>
            ))}
          </ul>
        </section>

        <section className="sl-tutor">
          <div className="sl-wrap">
            <h2>Ask your slides a question. Get the page, not a guess.</h2>
            <div className="sl-qa">
              <div><p className="sl-note">Example</p><p className="sl-question">“Why does paging need a TLB?”</p></div>
              <div>
                <p>Every memory access needs the page table first, so without help each read costs two trips to memory. The TLB keeps recent translations close to the CPU.</p>
                <p className="sl-sources"><span>Unit 3, p. 18</span><span>Unit 3, p. 21</span></p>
              </div>
            </div>
          </div>
        </section>

        <section className="sl-wrap sl-split">
          <div><h2>Try it. Fill in a week.</h2><p>Each bubble is one material. You create your own roadmap after you sign up.</p></div>
          <TryIt />
        </section>

        <section className="sl-end">
          <div className="sl-wrap"><h2>Start with week one today</h2><Link className="sl-btn sl-btn-big" to={start.to}>{start.label}</Link></div>
        </section>
      </main>

      <footer><div className="sl-wrap"><Logo /><span>© {new Date().getFullYear()} Axiona</span></div></footer>
    </div>
  )
}

export default StudentLanding
