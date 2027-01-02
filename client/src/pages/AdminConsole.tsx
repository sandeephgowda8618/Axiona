import React, { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'
import axios from '../api/axios'
import { getErrorMessage } from '../api/studyAI'
import { initialsOf } from '../components/Layout'
import { Chip, Icon, IconName, Input, Pager, SearchBox, Select, Toast } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { localDay } from '../services/activity'
import { saveBlob } from '../services/files'
import NotFoundPage from './NotFoundPage'
import '../styles/axiona.css'

GlobalWorkerOptions.workerSrc = workerUrl

interface Row { title: string; value: number }
interface Analytics {
  totals: { users: number; newUsers: number; content: number; notes: number; newNotes: number; active: number }
  added: { day: string; value: number }[]
  library: Row[]
  studied: Row[]
  saved: Row[]
  writers: Row[]
}
type Kind = 'material' | 'book' | 'video' | 'playlist'
interface Item { id: string; kind: Kind; title: string; topic?: string; semester?: number; pages?: number; hidden: boolean; added: string | null }
interface Member { id: string; fullName: string; email: string; joined: string; banned: boolean; isAdmin: boolean; notes: number; lastStudied: string | null }

const KIND_NAMES: Record<Kind, string> = { material: 'Lecture', book: 'Book', video: 'Video', playlist: 'Playlist' }
const shortDate = (date: string | null) => (date ? new Date(date.length === 10 ? `${date}T12:00` : date).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' }) : '–')

/** Quotes every cell, and stops spreadsheets from running a cell as a formula */
const saveCsv = (name: string, rows: (string | number)[][]) => {
  const cell = (value: string | number) => `"${String(value).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
  saveBlob(new Blob([rows.map(row => row.map(cell).join(',')).join('\n')], { type: 'text/csv' }), `${name}-${localDay()}.csv`)
}

/** Loads again whenever the address changes, and ignores answers that arrive too late */
const useAdminData = <T,>(path: string) => {
  const [data, setData] = useState<T | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    let isCurrent = true
    axios.get(`/admin/${path}`)
      .then(response => { if (isCurrent) { setData(response.data.data); setProblem(null) } })
      .catch(error => { if (isCurrent) setProblem(getErrorMessage(error, 'Could not load this page. Check that the server is running, then reload.')) })
    return () => { isCurrent = false }
  }, [path, round])
  return { data, problem, reload: () => setRound(count => count + 1) }
}

const Problem: React.FC<{ text: string | null }> = ({ text }) => (text ? <p role="alert" className="ax-notice ax-notice-bad">{text}</p> : null)

const Ranking: React.FC<{ title: string; hint: string; rows: Row[]; file: string }> = ({ title, hint, rows, file }) => {
  const most = Math.max(...rows.map(row => row.value), 1)
  return (
    <section className="ax-box ax-ranking">
      <div className="ax-between">
        <div><h2>{title}</h2><span className="ax-soft">{hint}</span></div>
        <button type="button" className="ax-btn ax-btn-bare" disabled={!rows.length} aria-label={`Download ${title} as CSV`} onClick={() => saveCsv(file, [['Name', 'Count'], ...rows.map(row => [row.title, row.value])])}><Icon name="download" size={18} />CSV</button>
      </div>
      {rows.length === 0 && <p className="ax-soft">Nothing yet.</p>}
      <ul>
        {rows.map((row, index) => (
          <li key={index}><span>{row.title}</span><strong>{row.value.toLocaleString('en')}</strong><i style={{ width: `${(row.value / most) * 100}%` }} /></li>
        ))}
      </ul>
    </section>
  )
}

const AnalyticsPage: React.FC = () => {
  const [days, setDays] = useState(7)
  const { data, problem } = useAdminData<Analytics>(`analytics?days=${days}`)
  const range = days === 1 ? 'today' : `in the last ${days} days`
  const most = Math.max(...(data?.added.map(({ value }) => value) ?? []), 1)
  return (
    <>
      <div className="ax-between">
        <h1>Analytics</h1>
        <div className="ax-row" role="group" aria-label="Period">
          {[[1, 'Today'], [7, '7 days'], [30, '30 days']].map(([value, label]) => <Chip key={value} on={days === value} onClick={() => setDays(value as number)}>{label}</Chip>)}
        </div>
      </div>
      <Problem text={problem} />
      {!data && !problem && <p className="ax-soft">Loading…</p>}
      {data && (
        <>
          <div className="ax-stats">
            {([
              ['Users', data.totals.users, `${data.totals.newUsers} new ${range}`],
              ['Content items', data.totals.content, `${data.added.reduce((sum, { value }) => sum + value, 0)} added ${range}`],
              ['Notes', data.totals.notes, `${data.totals.newNotes} new ${range}`],
              ['Students active', data.totals.active, range]
            ] as [string, number, string][]).map(([label, value, hint]) => (
              <div key={label}><span className="ax-soft">{label}</span><strong className="ax-big">{value.toLocaleString('en')}</strong><span>{hint}</span></div>
            ))}
          </div>
          <div className="ax-boxes">
            <section className="ax-box ax-ranking">
              <div><h2>Added</h2><span className="ax-soft">Files and videos per day</span></div>
              <ul className="ax-chart" style={{ gridTemplateColumns: `repeat(${days}, 1fr)` }} aria-label="Items added per day">
                {data.added.map(({ day, value }) => (
                  <li key={day} title={`${shortDate(day)}: ${value}`}>
                    <div>{(days < 30 || value > 0) && value}<i className={value ? '' : 'zero'} style={{ height: Math.round((value / most) * 124) }} /></div>
                    <span className="ax-soft">{days < 30 ? new Date(`${day}T12:00`).toLocaleDateString('en', { weekday: 'short' }) : Number(day.slice(8)) % 5 === 0 ? Number(day.slice(8)) : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
            <Ranking title="What the library holds" hint="Everything students can open" rows={data.library} file="library" />
            <Ranking title="Most studied" hint={`Students who opened it ${range}`} rows={data.studied} file="most-studied" />
            <Ranking title="Most saved" hint="Times added to a rack" rows={data.saved} file="most-saved" />
            <Ranking title="Most notes written" hint="Per student" rows={data.writers} file="most-notes" />
          </div>
        </>
      )}
    </>
  )
}

const AddPdfPage: React.FC = () => {
  const { data } = useAdminData<{ topics: string[] }>('content')
  const [file, setFile] = useState<{ file: File; pages: number } | null>(null)
  const [form, setForm] = useState({ title: '', subject: '', semester: '3', unit: '' })
  const [problem, setProblem] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const choose = async (chosen?: File) => {
    if (!chosen) return
    setProblem(null)
    try {
      const pdf = await getDocument({ data: await chosen.arrayBuffer() }).promise
      setFile({ file: chosen, pages: pdf.numPages })
      setForm(current => ({ ...current, title: current.title || chosen.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ') }))
      pdf.destroy()
    } catch {
      setProblem('This file cannot be opened as a PDF.')
    }
  }

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!file) return setProblem('Choose a PDF first.')
    setBusy(true)
    setProblem(null)
    const body = new FormData()
    Object.entries({ ...form, pages: String(file.pages) }).forEach(([key, value]) => body.append(key, value))
    body.append('pdf', file.file)
    try {
      const response = await axios.post('/admin/pdfs', body, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000 })
      setMessage(`Added “${response.data.data.title}”`)
      setFile(null)
      setForm(current => ({ ...current, title: '' }))
    } catch (error) {
      setProblem(getErrorMessage(error, 'The upload failed. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const set = (key: keyof typeof form) => (value: string) => setForm(current => ({ ...current, [key]: value }))
  return (
    <form className="ax-admin-form" onSubmit={send}>
      <h1>Add a PDF</h1>
      <label className="ax-drop" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); choose(event.dataTransfer.files[0]) }}>
        <Icon name="file" size={40} />
        <span><strong>{file ? file.file.name : 'Drop a PDF here'}</strong><span className="ax-soft">{file ? `${file.pages} ${file.pages === 1 ? 'page' : 'pages'}, ${(file.file.size / 1048576).toFixed(1)} MB` : 'Up to 100 MB'}</span></span>
        <input type="file" accept="application/pdf" aria-label="PDF file" onChange={event => { choose(event.target.files?.[0]); event.target.value = '' }} />
        <span className="ax-btn">{file ? 'Choose another file' : 'Choose a file'}</span>
      </label>
      <Input label="Title (required)" required maxLength={200} value={form.title} onChange={event => set('title')(event.target.value)} />
      <Input label="Subject (required)" required maxLength={200} list="subjects" hint="Pick one from the list, or type a new one" value={form.subject} onChange={event => set('subject')(event.target.value)} />
      <datalist id="subjects">{data?.topics.map(topic => <option key={topic} value={topic} />)}</datalist>
      <div className="ax-pair">
        <Select label="Semester" value={form.semester} onChange={set('semester')} options={['1', '2', '3', '4', '5', '6', '7', '8']} />
        <Select label="Unit" value={form.unit} onChange={set('unit')} options={[['', 'No unit'], '1', '2', '3', '4', '5']} />
      </div>
      <Problem text={problem} />
      <button type="submit" className="ax-btn ax-btn-main" disabled={busy || !file || !form.title.trim() || !form.subject.trim()}><Icon name="upload" size={18} />{busy ? 'Uploading…' : 'Upload PDF'}</button>
      <Toast text={message} onDone={() => setMessage(null)} />
    </form>
  )
}

interface Found { kind: 'playlist' | 'video'; title: string; channelName: string; thumbnailUrl: string }

const AddPlaylistPage: React.FC = () => {
  const { data } = useAdminData<{ topics: string[] }>('content?kind=video')
  const [link, setLink] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const [topic, setTopic] = useState('')
  const [description, setDescription] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      setProblem(getErrorMessage(error, 'That did not work. Please try again.'))
    } finally {
      setBusy(false)
    }
  }
  const check = (event: React.FormEvent) => {
    event.preventDefault()
    run(async () => setFound((await axios.get('/admin/videos/check', { params: { link } })).data.data))
  }
  const add = (event: React.FormEvent) => {
    event.preventDefault()
    run(async () => {
      const response = await axios.post('/admin/videos', { link, topic, description })
      setMessage(`Added “${response.data.data.title}”`)
      setLink('')
      setFound(null)
      setDescription('')
    })
  }

  return (
    <div className="ax-admin-form">
      <h1>Add a playlist</h1>
      <form className="ax-panel ax-linkcheck" onSubmit={check}>
        <Input label="YouTube playlist or video link (required)" type="url" required placeholder="https://www.youtube.com/playlist?list=…" value={link} onChange={event => { setLink(event.target.value); setFound(null) }} />
        <button type="submit" className="ax-btn ax-btn-main" disabled={busy || !link}>Check link</button>
      </form>
      <Problem text={problem} />
      {found && (
        <form onSubmit={add} className="ax-admin-form">
          <article className="ax-row" style={{ gap: 18, flexWrap: 'nowrap' }}>
            <img src={found.thumbnailUrl} alt="" width={200} style={{ borderRadius: 8 }} />
            <div><h2>{found.title}</h2><p className="ax-soft">{found.channelName}, {found.kind}</p></div>
          </article>
          <Input label="Topic (required)" required maxLength={100} list="topics" hint="Pick one from the list, or type a new one" value={topic} onChange={event => setTopic(event.target.value)} />
          <datalist id="topics">{data?.topics.map(name => <option key={name} value={name} />)}</datalist>
          <div className="ax-field"><label htmlFor="about">Description</label><textarea id="about" className="ax-input" rows={4} maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} /></div>
          <button type="submit" className="ax-btn ax-btn-main" disabled={busy || !topic.trim()}><Icon name="plus" size={18} />Add {found.kind}</button>
        </form>
      )}
      <Toast text={message} onDone={() => setMessage(null)} />
    </div>
  )
}

const ContentPage: React.FC = () => {
  const [filters, setFilters] = useState({ kind: '', topic: '', status: '', search: '', page: 1 })
  const { data, problem, reload } = useAdminData<{ items: Item[]; total: number; pages: number; topics: string[] }>(`content?${new URLSearchParams({ ...filters, page: String(filters.page) })}`)
  const [ticked, setTicked] = useState<Item[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const set = (changes: Partial<typeof filters>) => { setFilters(current => ({ ...current, page: 1, ...changes })); setTicked([]) }
  const isTicked = (item: Item) => ticked.some(other => other.id === item.id)

  const setHidden = async (hidden: boolean) => {
    try {
      await axios.patch('/admin/content', { items: ticked.map(({ id, kind }) => ({ id, kind })), hidden })
      setMessage(`${ticked.length} ${ticked.length === 1 ? 'item is' : 'items are'} now ${hidden ? 'hidden' : 'shown'}`)
      setTicked([])
      reload()
    } catch (error) {
      setMessage(getErrorMessage(error, 'That did not save. Please try again.'))
    }
  }

  return (
    <>
      <div className="ax-between">
        <h1>Manage content</h1>
        <div className="ax-row">
          <Link to="/admin/add-playlist" className="ax-btn"><Icon name="plus" size={18} />Add playlist</Link>
          <Link to="/admin/add-pdf" className="ax-btn ax-btn-main"><Icon name="plus" size={18} />Add PDF</Link>
        </div>
      </div>
      <div className="ax-row" role="group" aria-label="Type">
        {[['', 'Everything'], ['material', 'Lectures'], ['book', 'Books'], ['video', 'Playlists and videos']].map(([value, label]) => <Chip key={value} on={filters.kind === value} onClick={() => set({ kind: value })}>{label}</Chip>)}
      </div>
      <div className="ax-filters" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <SearchBox label="Search" showLabel placeholder="Search by title" value={filters.search} onChange={search => set({ search })} />
        <Select label="Topic" value={filters.topic} onChange={topic => set({ topic })} options={[['', 'All topics'], ...(data?.topics ?? [])]} />
        <Select label="Visibility" value={filters.status} onChange={status => set({ status })} options={[['', 'Any'], ['shown', 'Shown'], ['hidden', 'Hidden']]} />
      </div>
      <Problem text={problem} />
      {ticked.length > 0 && (
        <div className="ax-selected"><strong>{ticked.length} selected</strong>
          <div className="ax-row"><button type="button" className="ax-btn" onClick={() => setHidden(true)}>Hide</button><button type="button" className="ax-btn" onClick={() => setHidden(false)}>Show</button></div>
        </div>
      )}
      {!data && !problem && <p className="ax-soft">Loading…</p>}
      {data?.total === 0 && <p className="ax-notice">Nothing matches.</p>}
      {!!data?.total && (
        <>
          <div className="ax-table">
            <table>
              <thead><tr>
                <th><input type="checkbox" aria-label="Select this page" checked={data.items.every(isTicked)} onChange={event => setTicked(event.target.checked ? data.items : [])} /></th>
                <th>Title</th><th>Topic</th><th>Visibility</th><th>Added</th><th>Length</th>
              </tr></thead>
              <tbody>
                {data.items.map(item => (
                  <tr key={`${item.kind}${item.id}`}>
                    <td><input type="checkbox" aria-label={`Select ${item.title}`} checked={isTicked(item)} onChange={() => setTicked(isTicked(item) ? ticked.filter(other => other.id !== item.id) : [...ticked, item])} /></td>
                    <td><strong>{item.title}</strong><span className="ax-soft">{KIND_NAMES[item.kind]}</span></td>
                    <td>{item.topic ?? '–'}{item.semester && <span className="ax-soft">Semester {item.semester}</span>}</td>
                    <td><span className={`ax-tag ${item.hidden ? '' : 'ax-tag-on'}`}>{item.hidden ? 'Hidden' : 'Shown'}</span></td>
                    <td>{shortDate(item.added)}</td>
                    <td>{item.pages ? `${item.pages} ${item.pages === 1 ? 'page' : 'pages'}` : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ax-between">
            <span className="ax-soft">{data.total.toLocaleString('en')} {data.total === 1 ? 'item' : 'items'}</span>
            <Pager page={filters.page} pages={data.pages} onChange={page => set({ page })} />
          </div>
        </>
      )}
      <Toast text={message} onDone={() => setMessage(null)} />
    </>
  )
}

const UsersPage: React.FC = () => {
  const [filters, setFilters] = useState({ status: '', search: '', page: 1 })
  const { data, problem, reload } = useAdminData<{ users: Member[]; total: number; pages: number }>(`users?${new URLSearchParams({ ...filters, page: String(filters.page) })}`)
  const [message, setMessage] = useState<string | null>(null)
  const set = (changes: Partial<typeof filters>) => setFilters(current => ({ ...current, page: 1, ...changes }))

  const change = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work()
      setMessage(done)
      reload()
    } catch (error) {
      setMessage(getErrorMessage(error, 'That did not work. Please try again.'))
    }
  }
  const remove = (member: Member) => window.confirm(`Delete ${member.fullName} (${member.email}) and everything they saved? This cannot be undone.`) &&
    change(() => axios.delete(`/admin/users/${member.id}`), `${member.fullName} is deleted`)

  return (
    <>
      <div className="ax-between">
        <h1>Users</h1>
        <button type="button" className="ax-btn" disabled={!data?.total} onClick={() => data && saveCsv('users', [['Name', 'Email', 'Status', 'Joined', 'Last studied', 'Notes'], ...data.users.map(member => [member.fullName, member.email, member.banned ? 'Banned' : 'Active', shortDate(member.joined), shortDate(member.lastStudied), member.notes])])}><Icon name="download" size={18} />Export this page</button>
      </div>
      <div className="ax-row" role="group" aria-label="Status">
        {[['', 'All'], ['active', 'Active'], ['banned', 'Banned'], ['recent', 'Joined recently']].map(([value, label]) => <Chip key={value} on={filters.status === value} onClick={() => set({ status: value })}>{label}</Chip>)}
      </div>
      <div style={{ maxWidth: 420 }}><SearchBox label="Search" showLabel placeholder="Name or email" value={filters.search} onChange={search => set({ search })} /></div>
      <Problem text={problem} />
      {!data && !problem && <p className="ax-soft">Loading…</p>}
      {data?.total === 0 && <p className="ax-notice">No users match.</p>}
      {!!data?.total && (
        <>
          <div className="ax-table">
            <table>
              <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Last studied</th><th>Notes</th><th><span className="ax-hidden">Actions</span></th></tr></thead>
              <tbody>
                {data.users.map(member => (
                  <tr key={member.id}>
                    <td><div className="ax-row" style={{ flexWrap: 'nowrap' }}><span className="ax-avatar" style={{ background: 'var(--pale)' }} aria-hidden="true">{initialsOf(member.fullName)}</span><div><strong>{member.fullName}</strong><span className="ax-soft">{member.email}</span></div></div></td>
                    <td>{member.isAdmin ? 'Admin' : 'Student'}</td>
                    <td><span className={`ax-tag ${member.banned ? '' : 'ax-tag-on'}`}>{member.banned ? 'Banned' : 'Active'}</span></td>
                    <td>{shortDate(member.joined)}</td><td>{shortDate(member.lastStudied)}</td><td>{member.notes}</td>
                    <td>{!member.isAdmin && (
                      <div className="ax-row" style={{ flexWrap: 'nowrap' }}>
                        <button type="button" className="ax-btn" aria-label={`${member.banned ? 'Unban' : 'Ban'} ${member.fullName}`} onClick={() => change(() => axios.patch(`/admin/users/${member.id}`, { banned: !member.banned }), `${member.fullName} is ${member.banned ? 'no longer banned' : 'banned'}`)}>{member.banned ? 'Unban' : 'Ban'}</button>
                        <button type="button" className="ax-btn ax-btn-danger" aria-label={`Delete ${member.fullName}`} onClick={() => remove(member)}>Delete</button>
                      </div>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ax-between">
            <span className="ax-soft">{data.total.toLocaleString('en')} {data.total === 1 ? 'user' : 'users'}</span>
            <Pager page={filters.page} pages={data.pages} onChange={page => set({ page })} />
          </div>
        </>
      )}
      <Toast text={message} onDone={() => setMessage(null)} />
    </>
  )
}

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: '/admin/analytics', label: 'Analytics', icon: 'chart' },
  { to: '/admin/add-pdf', label: 'Add PDF', icon: 'file' },
  { to: '/admin/add-playlist', label: 'Add playlist', icon: 'play' },
  { to: '/admin/content', label: 'Manage content', icon: 'rack' },
  { to: '/admin/users', label: 'Users', icon: 'people' }
]

const AdminConsole: React.FC = () => {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  if (!user?.isAdmin) return <NotFoundPage />
  const logo = <Link to="/admin/analytics" className="ax-logo"><span>A</span>Axiona</Link>
  return (
    <div className="ax">
      <div className="ax-bar">
        {logo}
        <button type="button" className="ax-btn ax-btn-square ax-btn-bare" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
      </div>
      <aside className={`ax-side ${open ? 'open' : ''}`}>
        {!open && logo}
        <nav aria-label="Admin" className="ax-nav">
          {LINKS.map(({ to, label, icon }) => <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined}><Icon name={icon} />{label}</Link>)}
        </nav>
        <div className="ax-side-foot">
          <nav aria-label="Leave" className="ax-nav"><a href="/dashboard" onClick={event => { event.preventDefault(); navigate('/dashboard') }}><Icon name="left" />Student view</a></nav>
          <div className="ax-me"><span className="ax-avatar" aria-hidden="true">{initialsOf(user.fullName)}</span><div><strong>{user.fullName}</strong><small>Admin console</small></div></div>
        </div>
      </aside>
      <main className="ax-main">
        <Routes>
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="add-pdf" element={<AddPdfPage />} />
          <Route path="add-playlist" element={<AddPlaylistPage />} />
          <Route path="content" element={<ContentPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="*" element={<Navigate to="/admin/analytics" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default AdminConsole
