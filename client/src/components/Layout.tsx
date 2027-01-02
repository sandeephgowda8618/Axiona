import React, { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Icon, IconName } from './ui'
import '../styles/axiona.css'

const LINKS: { to: string; label: string; icon: IconName; also?: string[] }[] = [
  { to: '/dashboard', label: 'Home', icon: 'home', also: ['/roadmap'] },
  { to: '/study-materials', label: 'Study materials', icon: 'file', also: ['/library', '/studypes', '/subject', '/pdf'] },
  { to: '/tutorial-hub', label: 'Tutorials', icon: 'play', also: ['/video', '/tutorial-player'] },
  { to: '/workspace', label: 'Workspace', icon: 'workspace' },
  { to: '/study-buddy', label: 'Study Buddy', icon: 'chat' },
  { to: '/quiz', label: 'Quizzes', icon: 'quiz' },
  { to: '/my-rack', label: 'My Rack', icon: 'rack' },
  { to: '/conference', label: 'Conference', icon: 'people' }
]

export const initialsOf = (name = '') =>
  name.split(/\s+/).filter(Boolean).map(word => word[0]).slice(0, 2).join('').toUpperCase() || '?'

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])

  const item = ({ to, label, icon, also = [] }: typeof LINKS[number]) => (
    <Link key={to} to={to} aria-current={[to, ...also].some(path => pathname.startsWith(path)) ? 'page' : undefined}>
      <Icon name={icon} />{label}
    </Link>
  )
  const logo = <Link to="/dashboard" className="ax-logo"><span>A</span>Axiona</Link>

  return (
    <div className="ax">
      <div className="ax-bar">
        {logo}
        <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'close' : 'menu'} />
        </button>
      </div>
      <aside className={`ax-side ${open ? 'open' : ''}`}>
        {!open && logo}
        <nav aria-label="Main" className="ax-nav">{LINKS.map(item)}</nav>
        <div className="ax-side-foot">
          <nav aria-label="Account" className="ax-nav">
            {user?.isAdmin && item({ to: '/admin', label: 'Admin console', icon: 'chart' })}
            {item({ to: '/settings', label: 'Settings', icon: 'settings' })}
          </nav>
          {user && (
            <div className="ax-me">
              <span className="ax-avatar" aria-hidden="true">{initialsOf(user.fullName)}</span>
              <div><strong>{user.fullName}</strong><small>{user.email}</small></div>
              <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-label="Log out" title="Log out"
                onClick={() => { logout(); navigate('/login') }}><Icon name="logout" size={18} /></button>
            </div>
          )}
        </div>
      </aside>
      <main className="ax-main">{children}</main>
    </div>
  )
}

export default Layout
