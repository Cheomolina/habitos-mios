import { copyText } from '../lib/clipboard.js'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  today, addObservation, addPause, deleteHabit, getHabit, removeObservation, removePause,
  setDayLog, toggleCheckin, toggleSkip, updateHabit, STATUSES,
} from '../data/habitsStore.js'
import { STATE_LABEL, dayState, describeSchedule } from '../data/schedule.js'
import { getShareLink, regenerateShareLink, stopSharing } from '../data/share.js'
import { useAuth } from '../auth.jsx'
import { useSettings } from '../settings.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import MonthGrid from '../components/MonthGrid.jsx'
import StatsRow from '../components/StatsRow.jsx'
import { Legend, Mark, bgFor } from '../components/dayView.jsx'
import { NoteField, RatingInput } from '../components/DayInputs.jsx'
import BadHabitDetail from './BadHabitDetail.jsx'

function DayPanel({ habit, dayKey, apply }) {
  const { on } = useSettings()
  const state = dayState(habit, dayKey)
  const log = habit.dayLog[dayKey] ?? {}
  const done = habit.checkins.includes(dayKey)
  const skipped = habit.skipped.includes(dayKey)
  return (
    <div className="day-panel">
      <h4>{dayKey} <span className="muted small">· {STATE_LABEL[state]}</span></h4>
      <div className="actions">
        <button className="btn" disabled={skipped} onClick={() => apply(toggleCheckin(habit.id, dayKey))}>
          {done ? 'Undo done' : '✓ Mark done'}
        </button>
        <button className="btn" onClick={() => apply(toggleSkip(habit.id, dayKey))}>
          {skipped ? 'Undo not possible' : '– Not possible'}
        </button>
      </div>
      {on('rating') && <RatingInput value={log.rating} onChange={(r) => apply(setDayLog(habit.id, dayKey, { rating: r }))} />}
      {on('dayNotes') && (
        <NoteField key={`${habit.id}-${dayKey}`} value={log.note ?? ''} onSave={(note) => apply(setDayLog(habit.id, dayKey, { note }))} />
      )}
    </div>
  )
}

export default function HabitDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { on } = useSettings()
  const [habit, setHabit] = useState(undefined)
  const [text, setText] = useState('')
  const [mode, setMode] = useState('done')
  const [day, setDay] = useState(today())
  const [pause, setPause] = useState({ start: today(), end: today() })
  const [copied, setCopied] = useState(false)
  const { enabled } = useAuth()

  useEffect(() => { getHabit(id).then(setHabit) }, [id])

  if (habit === undefined) return <p>Loading…</p>
  if (habit === null) return <p>Habit not found. <Link to="/">Back</Link></p>

  const apply = async (p) => setHabit(await p)
  const hasDetails = on('dayNotes') || on('rating')
  const m = mode === 'details' && !hasDetails ? 'done' : mode

  async function addObs(e) {
    e.preventDefault()
    if (!text.trim()) return
    await apply(addObservation(id, text.trim()))
    setText('')
  }

  async function remove() {
    if (!confirm(`Delete "${habit.name}" permanently?`)) return
    await deleteHabit(id)
    navigate(habit.kind === 'bad' ? '/bad' : '/')
  }

  if (habit.kind === 'bad') return <BadHabitDetail habit={habit} apply={apply} onDelete={remove} />

  async function copyLink() {
    const { habit: h, url } = await getShareLink(habit)
    setHabit(h)
    if (!(await copyText(url))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function emailPartner() {
    const { habit: h, url } = await getShareLink(habit)
    setHabit(h)
    location.href = `mailto:${h.partner.email}?subject=${encodeURIComponent(`My habit: ${h.name}`)}&body=${encodeURIComponent(
      `Hi ${h.partner.name || ''},\n\nHere is my progress on "${h.name}":\n${url}\n`)}`
  }

  async function regenerate() {
    if (!confirm('Create a new link? Links you already sent will stop working.')) return
    const { habit: h } = await regenerateShareLink(habit)
    setHabit(h)
  }

  async function unshare() {
    if (!confirm('Stop sharing? Links you already sent will stop working.')) return
    setHabit(await stopSharing(habit))
  }

  return (
    <section className="detail" style={{ '--c': habit.color }}>
      <Link to="/" className="muted">← All habits</Link>
      <div className="detail-head">
        <div className="icon big">{habit.icon}</div>
        <div>
          <h2>{habit.name}</h2>
          <StatusBadge status={habit.status} />{' '}
          {on('categories') && habit.category && <span className="tag">{habit.category}</span>}{' '}
          <span className="muted small">reported {habit.reportedDate}</span>
        </div>
      </div>

      <StatsRow habit={habit} />

      {habit.description && <p>{habit.description}</p>}
      <p><strong>Objective:</strong> {habit.objective || '—'}</p>

      <div className="actions">
        <Link className="btn" to={`/habit/${id}/edit`}>Edit</Link>
        <select value={habit.status} onChange={(e) => apply(updateHabit(id, { status: e.target.value }))}>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn danger" onClick={remove}>Delete</button>
      </div>

      <h3>Calendar</h3>
      <p>
        <strong>Plan:</strong> {describeSchedule(habit.schedule)} · from {habit.schedule.startDate} to {habit.schedule.endDate}
        {habit.schedule.endDate < today() && ' (deadline passed)'}
      </p>
      <div className="mode">
        <button className={`chip ${m === 'done' ? 'on' : ''}`} onClick={() => setMode('done')}>✓ Mark done</button>
        <button className={`chip ${m === 'skip' ? 'on' : ''}`} onClick={() => setMode('skip')}>– Mark day as not possible</button>
        {hasDetails && (
          <button className={`chip ${m === 'details' ? 'on' : ''}`} onClick={() => setMode('details')}>📝 Day details</button>
        )}
      </div>
      <p className="muted small">
        {m === 'done' && 'Click a day to mark it done.'}
        {m === 'skip' && 'Click a day to mark it as not possible (click again to undo).'}
        {m === 'details' && 'Click a day to add a note or a mood / effort rating.'}
        {' '}{habit.checkins.length} day(s) done in total.
      </p>
      <MonthGrid
        selected={m === 'details' ? day : undefined}
        dayStyle={(key) => bgFor([habit], key)}
        onDayClick={(key) => {
          if (m === 'done') apply(toggleCheckin(id, key))
          else if (m === 'skip') apply(toggleSkip(id, key))
          else setDay(key)
        }}
        renderDay={(key) => {
          const log = habit.dayLog[key]
          return (
            <>
              <Mark habit={habit} state={dayState(habit, key)} />
              {log && (
                <span className="log">
                  {on('rating') && log.rating ? `★${log.rating}` : ''}
                  {on('dayNotes') && log.note ? '📝' : ''}
                </span>
              )}
            </>
          )
        }}
      />
      <Legend color={habit.color} />
      {m === 'details' && <DayPanel habit={habit} dayKey={day} apply={apply} />}

      {on('pause') && (
        <>
          <h3>Pauses</h3>
          <p className="muted small">Nothing is planned during a pause, and it doesn't break streaks.</p>
          {habit.pauses.length > 0 && (
            <ul className="obs-list">
              {habit.pauses.map((p) => (
                <li key={p.id}>⏸ {p.start} → {p.end}
                  <button className="link" onClick={() => apply(removePause(id, p.id))} aria-label="Remove pause">✕</button>
                </li>
              ))}
            </ul>
          )}
          <form className="obs-form" onSubmit={(e) => {
            e.preventDefault()
            if (pause.end < pause.start) return
            apply(addPause(id, pause.start, pause.end))
          }}>
            <input type="date" value={pause.start} onChange={(e) => setPause({ ...pause, start: e.target.value })} aria-label="Pause start" />
            <input type="date" value={pause.end} min={pause.start} onChange={(e) => setPause({ ...pause, end: e.target.value })} aria-label="Pause end" />
            <button className="btn" type="submit">Add pause</button>
          </form>
        </>
      )}

      {on('partner') && (
        <>
          <h3>Accountability partner</h3>
          {habit.partner?.name || habit.partner?.email
            ? <p>{habit.partner.name} {habit.partner.email && <span className="muted">({habit.partner.email})</span>}</p>
            : <p className="muted">No partner yet. Add one with Edit.</p>}
          <div className="actions">
            <button className="btn" onClick={copyLink}>{copied ? 'Link copied ✓' : '🔗 Copy share link'}</button>
            {habit.partner?.email && <button className="btn" onClick={emailPartner}>✉ Email partner</button>}
            {enabled && habit.shareToken && (
              <>
                <button className="btn" onClick={regenerate}>New link</button>
                <button className="btn danger" onClick={unshare}>Stop sharing</button>
              </>
            )}
          </div>
          <p className="muted small">
            {enabled
              ? `The link shows this habit's calendar live, read-only, to anyone who has it (no notes, ratings or observations).${habit.shareToken ? ' Sharing is on.' : ''}`
              : "The link is a read-only snapshot of this habit's calendar as of today (no notes, ratings or observations)."}
          </p>
        </>
      )}

      <h3>Recent observations</h3>
      <form className="obs-form" onSubmit={addObs}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="How did it go today?" />
        <button className="btn primary" type="submit">Add</button>
      </form>
      {habit.observations.length === 0 && <p className="muted">No observations yet.</p>}
      <ul className="obs-list">
        {habit.observations.map((o) => (
          <li key={o.id}>
            <span className="muted small">{o.date}</span> {o.text}
            <button className="link" onClick={() => apply(removeObservation(id, o.id))} aria-label="Remove">✕</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
