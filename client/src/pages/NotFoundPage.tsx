import React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/ui'
import '../styles/axiona.css'

// 404, filled in on an answer sheet
const SHEET = [
  '..................',
  '.#..#...##...#..#.',
  '.#..#..#..#..#..#.',
  '.#..#..#..#..#..#.',
  '.####..#..#..####.',
  '....#..#..#.....#.',
  '....#..#..#.....#.',
  '....#...##......#.',
  '..................'
]

const NotFoundPage: React.FC = () => {
  const navigate = useNavigate()
  return (
    <div className="ax ax-lost">
      <Link to="/" className="ax-logo"><span>A</span>Axiona</Link>
      <main>
        <svg role="img" aria-label="404 filled in on an answer sheet" viewBox="0 0 576 288">
          {SHEET.flatMap((row, y) => [...row].map((cell, x) => (
            <circle key={`${x}-${y}`} cx={16 + x * 32} cy={16 + y * 32} r="11.5" strokeWidth="1.5"
              fill={cell === '#' ? 'var(--blue)' : 'var(--paper)'} stroke={cell === '#' ? 'var(--blue)' : 'var(--rose)'} />
          )))}
        </svg>
        <h1>Oops, this page is not in the syllabus.</h1>
        <div className="ax-row">
          <Link to="/dashboard" className="ax-btn ax-btn-main"><Icon name="home" />Go to Home</Link>
          <button type="button" className="ax-btn" onClick={() => navigate(-1)}><Icon name="left" size={18} />Back</button>
        </div>
      </main>
    </div>
  )
}

export default NotFoundPage
