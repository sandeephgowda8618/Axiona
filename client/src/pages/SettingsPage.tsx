import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { initialsOf } from '../components/Layout'
import { Chip, Icon, Input, Toast } from '../components/ui'
import { API_BASE_URL } from '../config/api'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { localDay } from '../services/activity'
import { saveBlob } from '../services/files'
import { authFetch } from '../services/session'

const call = async (path: string, method = 'GET', body?: unknown) => {
  const response = await authFetch(`${API_BASE_URL}/account${path}`, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || result.message || 'Something went wrong. Please try again.')
  return result
}

const Row: React.FC<{ title: string; text: string; children: React.ReactNode }> = ({ title, text, children }) => (
  <div className="ax-between" style={{ flexWrap: 'nowrap' }}>
    <div><strong>{title}</strong><p className="ax-soft">{text}</p></div>
    {children}
  </div>
)

const SettingsPage: React.FC = () => {
  const { user, changePassword, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [passwords, setPasswords] = useState({ current: '', next: '', again: '' })
  const [passwordProblem, setPasswordProblem] = useState<string | null>(null)
  const [closing, setClosing] = useState<string | null>(null)
  const [closeProblem, setCloseProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  if (!user) return null

  const run = async (work: () => Promise<void>, onProblem: (text: string) => void) => {
    setBusy(true)
    try {
      await work()
    } catch (error: any) {
      onProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  const updatePassword = (event: React.FormEvent) => {
    event.preventDefault()
    if (passwords.next !== passwords.again) return setPasswordProblem('The two new passwords are different.')
    setPasswordProblem(null)
    run(async () => {
      await changePassword(passwords.current, passwords.next)
      setPasswords({ current: '', next: '', again: '' })
      setMessage('Password updated. Other devices are signed out.')
    }, setPasswordProblem)
  }

  const exportData = () => run(async () => {
    saveBlob(new Blob([JSON.stringify(await call('/export'), null, 2)], { type: 'application/json' }), `axiona-data-${localDay()}.json`)
  }, setMessage)

  const deleteStudyData = () => {
    if (!window.confirm('Delete all your notes, saved files, progress, quiz results, roadmap and tutor conversations? This cannot be undone.')) return
    run(async () => {
      await call('/study-data', 'DELETE')
      sessionStorage.clear()
      setMessage('Your study data is deleted')
    }, setMessage)
  }

  const deleteAccount = (event: React.FormEvent) => {
    event.preventDefault()
    setCloseProblem(null)
    run(async () => {
      await call('', 'DELETE', { password: closing })
      sessionStorage.clear()
      logout()
      navigate('/')
    }, setCloseProblem)
  }

  const set = (key: keyof typeof passwords) => (event: React.ChangeEvent<HTMLInputElement>) => setPasswords({ ...passwords, [key]: event.target.value })

  return (
    <div className="ax-settings">
      <h1>Settings</h1>
      <section>
        <h2>Account</h2>
        <div>
          <div className="ax-row" style={{ gap: 14 }}>
            <span className="ax-avatar" style={{ width: 56, height: 56, fontSize: 22, background: 'var(--pale)' }} aria-hidden="true">{initialsOf(user.fullName)}</span>
            <div><strong style={{ fontSize: 18 }}>{user.fullName}</strong><p className="ax-soft">{user.email}</p></div>
          </div>
          <form onSubmit={updatePassword}>
            <Input label="Current password" type="password" autoComplete="current-password" required value={passwords.current} onChange={set('current')} />
            <div className="ax-pair">
              <Input label="New password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters" value={passwords.next} onChange={set('next')} />
              <Input label="Confirm new password" type="password" autoComplete="new-password" required value={passwords.again} onChange={set('again')} />
            </div>
            {passwordProblem && <p role="alert" className="ax-notice-bad">{passwordProblem}</p>}
            <button type="submit" className="ax-btn ax-btn-main" disabled={busy}>Update password</button>
          </form>
        </div>
      </section>
      <section>
        <h2>Theme</h2>
        <div className="ax-row" role="group" aria-label="Theme">
          <Chip on={theme === 'light'} onClick={() => setTheme('light')}>Light</Chip>
          <Chip on={theme === 'dark'} onClick={() => setTheme('dark')}>Dark</Chip>
        </div>
      </section>
      <section>
        <h2>Your data</h2>
        <Row title="Export data" text="Download everything Axiona stores about you as JSON">
          <button type="button" className="ax-btn" disabled={busy} onClick={exportData}><Icon name="download" size={18} />Export JSON</button>
        </Row>
      </section>
      <section>
        <h2>Delete</h2>
        <div>
          <Row title="Delete study data" text="Removes notes, saved files, progress and conversations. Your account stays.">
            <button type="button" className="ax-btn ax-btn-danger" disabled={busy} onClick={deleteStudyData}>Delete study data</button>
          </Row>
          <Row title="Delete account" text="Removes your account and all study data. This cannot be undone.">
            {closing === null && <button type="button" className="ax-btn ax-btn-danger" onClick={() => setClosing('')}>Delete account</button>}
          </Row>
          {closing !== null && (
            <form className="ax-panel" onSubmit={deleteAccount}>
              <Input label="Type your password to delete your account" type="password" autoComplete="current-password" required autoFocus value={closing} onChange={event => setClosing(event.target.value)} />
              {closeProblem && <p role="alert" className="ax-notice-bad">{closeProblem}</p>}
              <div className="ax-row">
                <button type="submit" className="ax-btn ax-btn-danger" disabled={busy || !closing}>Delete my account</button>
                <button type="button" className="ax-btn" onClick={() => { setClosing(null); setCloseProblem(null) }}>Keep it</button>
              </div>
            </form>
          )}
        </div>
      </section>
      <Toast text={message} onDone={() => setMessage(null)} />
    </div>
  )
}

export default SettingsPage
