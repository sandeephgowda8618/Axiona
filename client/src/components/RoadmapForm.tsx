import React, { useEffect, useState } from 'react'
import { getErrorMessage } from '../api/studyAI'
import { localDay } from '../services/activity'
import { SubjectFiles, getSubjectFiles } from '../services/quizMaker'
import { Goal, Roadmap, saveRoadmap } from '../services/roadmap'
import { Chip, Input, Select } from './ui'

const GOALS: [Goal, string, string][] = [
  ['understand', 'Learn it well', 'Time to read everything carefully'],
  ['exam', 'Pass the exam', 'A faster read of every lecture'],
  ['revise', 'Revise', 'A quick pass over what you studied']
]
const RATINGS = ['New to me', 'Know some', 'Know it well']

interface Props {
  current?: Roadmap | null
  onSaved: (roadmap: Roadmap) => void
  onCancel: () => void
  cancelLabel: string
}

const RoadmapForm: React.FC<Props> = ({ current, onSaved, onCancel, cancelLabel }) => {
  const [subjects, setSubjects] = useState<SubjectFiles[]>([])
  const [code, setCode] = useState(current?.course.code ?? '')
  const [goal, setGoal] = useState<Goal>(current?.goal ?? 'understand')
  const [hours, setHours] = useState(String(current?.hoursPerWeek ?? 6))
  const [deadline, setDeadline] = useState(current?.deadline ?? '')
  const [ratings, setRatings] = useState<Record<number, number>>(current?.ratings ?? {})
  const [skipped, setSkipped] = useState<number[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    getSubjectFiles().then(found => {
      const ready = found.filter(subject => subject.units.length)
      setSubjects(ready)
      const own = current && ready.find(subject => subject.code === current.course.code)
      if (own) setSkipped(own.units.filter(unit => !current.units.some(planned => planned.unit === unit)))
    }).catch(error => {
      console.error('Could not load the subjects:', error)
      setProblem('Could not load your subjects. Check that the server is running, then reload the page.')
    })
  }, [])

  const subject = subjects.find(item => item.code === code)
  const units = subject?.units.filter(unit => !skipped.includes(unit)) ?? []

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setIsSaving(true)
    setProblem(null)
    try {
      onSaved(await saveRoadmap({ course: code, goal, hoursPerWeek: Number(hours), deadline: deadline || null, units, ratings }))
    } catch (error) {
      setProblem(getErrorMessage(error, 'Your roadmap did not save. Please try again.'))
      setIsSaving(false)
    }
  }

  return (
    <form className="ax-admin-form" onSubmit={save}>
      <div><h1>{current ? 'Change my roadmap' : 'Create my roadmap'}</h1>
        <p className="ax-soft" style={{ marginTop: 8 }}>Axiona plans the weeks from your real lectures and adjusts them after every quiz.</p></div>
      <fieldset className="ax-choice">
        <legend>What you want to learn</legend>
        <Select label="Subject" value={code} onChange={next => { setCode(next); setRatings({}); setSkipped([]) }}
          options={[['', subjects.length ? 'Choose a subject' : 'Loading…'], ...subjects.map(item => [item.code, item.name] as [string, string])]} />
        <div className="ax-levels">
          {GOALS.map(([value, name, hint]) => (
            <label key={value} className={goal === value ? 'on' : ''}><input type="radio" name="goal" checked={goal === value} onChange={() => setGoal(value)} /><strong>{name}</strong><span className="ax-soft">{hint}</span></label>
          ))}
        </div>
      </fieldset>
      {subject && (
        <fieldset className="ax-choice">
          <legend>What you know already</legend>
          {subject.units.map(unit => (
            <div key={unit} className="ax-between" role="group" aria-label={`Unit ${unit}`}>
              <span><strong>Unit {unit}</strong>{subject.unitTitles[unit] && <span className="ax-soft"> {subject.unitTitles[unit]}</span>}</span>
              <span className="ax-row">
                {RATINGS.map((name, rating) => (
                  <Chip key={name} on={!skipped.includes(unit) && (ratings[unit] ?? 0) === rating}
                    onClick={() => { setRatings({ ...ratings, [unit]: rating }); setSkipped(skipped.filter(item => item !== unit)) }}>{name}</Chip>
                ))}
                <Chip on={skipped.includes(unit)} onClick={() => setSkipped([...skipped.filter(item => item !== unit), unit])}>Leave out</Chip>
              </span>
            </div>
          ))}
        </fieldset>
      )}
      <fieldset className="ax-choice">
        <legend>Your time</legend>
        <div className="ax-pair">
          <Input label="Hours per week" type="number" min={1} max={60} required value={hours} onChange={event => setHours(event.target.value)} />
          <Input label="Finish by (optional)" type="date" min={localDay()} value={deadline} onChange={event => setDeadline(event.target.value)} />
        </div>
      </fieldset>
      {problem && <p role="alert" className="ax-notice ax-notice-bad">{problem}</p>}
      <div className="ax-row">
        <button type="submit" className="ax-btn ax-btn-main" disabled={!units.length || isSaving}>{isSaving ? 'Saving…' : current ? 'Save changes' : 'Create roadmap'}</button>
        <button type="button" className="ax-btn" onClick={onCancel}>{cancelLabel}</button>
      </div>
    </form>
  )
}

export default RoadmapForm
