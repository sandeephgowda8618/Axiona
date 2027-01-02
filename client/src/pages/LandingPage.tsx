import React from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Dots } from '../components/ui'
import '../styles/axiona.css'
import '../styles/public.css'

/* The pictures below are built from the app's own styles, with sample content. They are images, not controls. */

const WorkspacePicture: React.FC = () => (
  <div className="pub-window" role="img" aria-label="The workspace: a lecture page on the left, and the tutor answering a question about it on the right with a link to page 18">
    <div className="pub-page">
      <h3>Translation look-aside buffer</h3>
      <p>The page table is kept in main memory, so every access needs two memory accesses: one for the table and one for the data.</p>
      <p><mark>A small, fast cache called the TLB keeps recent page-to-frame translations.</mark></p>
      <svg viewBox="0 0 520 190" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="2" y="62" width="104" height="52" rx="6" />
          <rect className="key" x="196" y="62" width="116" height="52" rx="6" />
          <rect x="412" y="62" width="106" height="52" rx="6" />
          <rect x="196" y="140" width="116" height="48" rx="6" />
          <path d="M106 88h84m-7-5 7 5-7 5M312 88h94m-7-5 7 5-7 5M254 114v20m-5-7 5 7 5-7M312 164h153v-44m-5 7 5-7 5 7" />
        </g>
        <g fill="currentColor" fontSize="17" fontWeight="600" textAnchor="middle">
          <text x="54" y="94">CPU</text><text x="254" y="94">TLB</text><text x="465" y="94">Memory</text><text x="254" y="170">Page table</text>
        </g>
        <g fill="currentColor" fontSize="15" textAnchor="middle"><text x="360" y="78">hit</text><text x="280" y="131">miss</text></g>
      </svg>
      <small>18</small>
    </div>
    <div className="pub-chat">
      <div className="ax-question">Why do we need a TLB if we already have a page table?</div>
      <div className="ax-answer">
        <p>Because the page table is in main memory. Without a TLB, every read costs two memory accesses: one to find the frame, and one to get the data.</p>
        <p>The TLB keeps recent translations close to the CPU, so most reads need only one.</p>
        <div className="ax-sources"><span className="ax-btn">Page 18</span><span className="ax-btn">Page 21</span></div>
      </div>
      <div className="ax-input">Ask about this PDF</div>
    </div>
  </div>
)

const MarkingPicture: React.FC = () => (
  <div className="pub-card" role="img" aria-label="A marked written answer with 3 of 4 marks: full marks for two points and none for the third">
    <div className="ax-between"><h3>Explain how a TLB speeds up paging.</h3><strong className="ax-big">3/4</strong></div>
    <ul className="ax-points">
      <li className="full"><strong>What the TLB stores</strong><span>Correct</span><b>1/1</b><p className="ax-soft">Recent page-to-frame translations.</p></li>
      <li className="full"><strong>What happens on a hit</strong><span>Correct</span><b>2/2</b><p className="ax-soft">You explained that the page table is skipped.</p></li>
      <li><strong>What happens on a miss</strong><span>Missing</span><b>0/1</b><p className="ax-soft">Not mentioned. See page 21.</p></li>
    </ul>
  </div>
)

const PLAN = [
  { title: 'Processes and threads', note: 'Finished', state: 'done', read: 5 },
  { title: 'CPU scheduling', note: 'Finished', state: 'done', read: 5 },
  { title: 'Memory management', note: '4 hours, week 1', state: 'now', read: 2 },
  { title: 'File systems', note: '3 hours, week 2', state: '', read: 0 }
]

const PlanPicture: React.FC = () => (
  <div className="pub-card" role="img" aria-label="A roadmap for Operating Systems: two units finished, memory management in week 1, file systems in week 2">
    <h3>Operating Systems</h3>
    <div className="ax-list">
      {PLAN.map(({ title, note, state, read }, index) => (
        <div key={title} className={`ax-step ${state}`}>
          <b>{index + 1}</b>
          <div><h3>{title}</h3><p className="ax-soft">{note}</p></div>
          <Dots done={read} />
        </div>
      ))}
    </div>
  </div>
)

const LandingPage: React.FC = () => {
  const { isAuthenticated } = useAuth()
  const start = isAuthenticated
    ? <Link className="ax-btn ax-btn-main" to="/dashboard">Go to your dashboard</Link>
    : <Link className="ax-btn ax-btn-main" to="/login" state={{ signUp: true }}>Create an account</Link>

  return (
    <div className="ax pub">
      <header className="pub-wrap">
        <Link className="ax-logo" to="/"><span aria-hidden="true">A</span>Axiona</Link>
        {!isAuthenticated && <Link className="ax-btn" to="/login">Log in</Link>}
      </header>

      <main>
        <section className="pub-wrap pub-hero">
          <h1>Read the lecture.<br />Ask when you’re stuck.</h1>
          <p>Axiona keeps your PES University lectures in one place, with a tutor that answers from them and shows you the page.</p>
          {start}
        </section>

        <section className="pub-wrap"><WorkspacePicture /></section>

        <section className="pub-wrap pub-pair">
          <div>
            <h2>Practise, and see where the marks went</h2>
            <p>Make a quiz from a subject, a unit or a single PDF. Written answers are marked point by point, so you know what to read again.</p>
          </div>
          <MarkingPicture />
        </section>

        <section className="pub-wrap pub-pair pub-flip">
          <div>
            <h2>A plan that fits your week</h2>
            <p>Say what you are studying and how many hours you have. Axiona spreads the lectures over the weeks, and your quiz results adjust the plan.</p>
          </div>
          <PlanPicture />
        </section>

        <section className="pub-wrap pub-more">
          <h2>Also in Axiona</h2>
          <dl>
            <div><dt>Library</dt><dd>Lectures, notes and reference books, sorted by subject.</dd></div>
            <div><dt>Video tutorials</dt><dd>Your notes stay beside the video as you watch.</dd></div>
            <div><dt>Study rooms</dt><dd>Chat and video with friends, in the browser.</dd></div>
          </dl>
        </section>

        <section className="pub-end">
          <div className="pub-wrap"><h2>Open your first lecture today</h2>{start}</div>
        </section>
      </main>

      <footer className="pub-wrap ax-soft">© {new Date().getFullYear()} Axiona</footer>
    </div>
  )
}

export default LandingPage
