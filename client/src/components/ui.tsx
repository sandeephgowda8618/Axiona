import React, { useEffect, useId } from 'react'

/** The design's 24×24 line icons */
const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  play: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  workspace: 'M3 5h18v14H3zM13 5v14M16 9h2M16 12h2',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  quiz: 'M5 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 7h7M13 17h7',
  rack: 'M4 4v16h16V4M8 4v16M12 4v16M16 8v12',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.5 2.5 3.5 5.5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  left: 'M14 6l-6 6 6 6',
  right: 'M10 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  menu: 'M4 7h16M4 12h16M4 17h16',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  micOff: 'M9 9v2a3 3 0 0 0 5 2M15 11V6a3 3 0 0 0-6-.5M5 11a7 7 0 0 0 11 5.5M12 18v3M4 4l16 16',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  video: 'M3 7h12v10H3zM15 11l6-3v8l-6-3z',
  share: 'M3 5h18v12H3zM9 21h6M12 14V8M9 11l3-3 3 3',
  send: 'M4 12l16-7-6 15-3-6z',
  edit: 'M4 20l1-4L16 5l3 3L8 19z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  bookmark: 'M7 4h10v16l-5-4-5 4z',
  like: 'M4 11h4v9H4zM8 11l4-7c2 0 2.5 1.5 2 3l-.7 3H19l-1.5 10H8',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9'
}
export type IconName = keyof typeof PATHS

export const Icon: React.FC<{ name: IconName; size?: number; filled?: boolean }> = ({ name, size = 20, filled }) => (
  <svg className="ax-icon" width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)

/** Progress as filled circles, like an answer sheet */
export const Dots: React.FC<{ done: number; of?: number; what?: string }> = ({ done, of = 5, what = 'read' }) => (
  <span className="ax-dots" role="img" aria-label={`${done} of ${of} parts ${what}`}>
    {Array.from({ length: of }, (_, index) => <i key={index} className={index < done ? 'on' : ''} />)}
  </span>
)

export const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button type="button" className="ax-chip" aria-pressed={on} onClick={onClick}>{children}</button>
)

export const Select: React.FC<{
  label: string
  value: string
  onChange: (value: string) => void
  options: (string | [value: string, label: string])[]
}> = ({ label, value, onChange, options }) => {
  const id = useId()
  return (
    <div className="ax-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="ax-input" value={value} onChange={event => onChange(event.target.value)}>
        {options.map(option => {
          const [key, text] = typeof option === 'string' ? [option, option] : option
          return <option key={key} value={key}>{text}</option>
        })}
      </select>
    </div>
  )
}

export const Input: React.FC<{ label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>> = ({ label, hint, ...input }) => {
  const id = useId()
  return (
    <div className="ax-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="ax-input" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <small id={`${id}-hint`} className="ax-soft">{hint}</small>}
    </div>
  )
}

export const SearchBox: React.FC<{
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  showLabel?: boolean
}> = ({ label, placeholder, value, onChange, showLabel }) => {
  const id = useId()
  return (
    <div className="ax-field">
      <label htmlFor={id} className={showLabel ? undefined : 'ax-hidden'}>{label}</label>
      <div className="ax-search">
        <Icon name="search" />
        <input id={id} type="search" className="ax-input" placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />
      </div>
    </div>
  )
}

/** Page numbers, shortened to the ones around the current page */
export const Pager: React.FC<{ page: number; pages: number; onChange: (page: number) => void }> = ({ page, pages, onChange }) => {
  if (pages < 2) return null
  const first = Math.max(1, Math.min(page - 1, pages - 3))
  const numbers = Array.from({ length: Math.min(4, pages) }, (_, index) => first + index)
  return (
    <nav aria-label="Pages" className="ax-row">
      <button type="button" className="ax-btn ax-btn-square" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}><Icon name="left" size={18} /></button>
      {numbers.map(number => (
        <button key={number} type="button" aria-label={`Page ${number}`} aria-current={number === page ? 'page' : undefined}
          className={`ax-btn ax-btn-square ${number === page ? 'ax-btn-main' : ''}`} onClick={() => onChange(number)}>{number}</button>
      ))}
      <button type="button" className="ax-btn ax-btn-square" aria-label="Next page" disabled={page === pages} onClick={() => onChange(page + 1)}><Icon name="right" size={18} /></button>
    </nav>
  )
}

export const Toast: React.FC<{ text: string | null; onDone: () => void }> = ({ text, onDone }) => {
  useEffect(() => {
    if (!text) return
    const timer = setTimeout(onDone, 3500)
    return () => clearTimeout(timer)
  }, [text, onDone])
  return <div role="status">{text && <div className="ax-toast">{text}</div>}</div>
}
