import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listHabits, setDayLog, toggleCheckin, today } from '../data/habitsStore.js'
import { dayState, describeSchedule, periodOf } from '../data/schedule.js'
import { streaks } from '../data/stats.js'
import { useSettings } from '../settings.jsx'
import { BadHabitRow } from '../components/badView.jsx'
import { NoteField, RatingInput } from '../components/DayInputs.jsx'

function TodayRow({ habit, state, onChange }) {
  const { on } = useSettings()
  const t = today()
  const log = habit.dayLog[t] ?? {}
  const [open, setOpen] = useState(false)
  const flex = habit.schedule.type === 'timesPer' && on('timesPerWeek') ? periodOf(habit, t) : null
  const blocked = state === 'skipped' || state === 'paused'

  return (
    <li className="today-row" style={{ '--c': habit.color }}>
      <div className="today-main">
        <button className={`tick ${state === 'done' ? 'on' : ''}`} disabled={blocked}
          onClick={() => onChange(toggleCheckin(habit.id, t))} aria-label={`Mark ${habit.name} done`}>
          {state === 'done' ? '✓' : ''}
        </button>
        <span className="icon sm">{habit.icon}</span>
        <div className="grow">
          <Link to={`/habit/${habit.id}`}><strong>{habit.name}</strong></Link>
          <div className="muted small">
            {flex ? `${flex.done}/${flex.target} this ${habit.schedule.period}` : describeSchedule(habit.schedule)}
            {state === 'skipped' && ' · not possible today'}
            {state === 'paused' && ' · paused'}
          </div>
        </div>
        {on('streaks') && <span className="small" title="Current streak">🔥 {streaks(habit).current}</span>}
        {(on('rating') || on('dayNotes')) && (
          <button className="btn small-btn" onClick={() => setOpen(!open)}>
            {log.note ? '📝 ' : ''}{log.rating ? `★${log.rating} ` : ''}{open ? 'Hide' : 'Note / mood'}
          </button>
        )}
      </div>
      {open && (
        <div className="today-extra">
          {on('rating') && <RatingInput value={log.rating} onChange={(r) => onChange(setDayLog(habit.id, t, { rating: r }))} />}
          {on('dayNotes') && <NoteField key={t} value={log.note ?? ''} onSave={(note) => onChange(setDayLog(habit.id, t, { note }))} />}
        </div>
      )}
    </li>
  )
}

export default function TodayPage() {
  const { on } = useSettings()
  const [habits, setHabits] = useState(null)
  useEffect(() => { listHabits().then(setHabits) }, [])
  if (!habits) return <p>Loading…</p>

  const t = today()
  const rows = habits.filter((h) => h.status === 'active' && h.kind !== 'bad').map((h) => ({ h, state: dayState(h, t) }))
  const planned = rows.filter((r) => ['planned', 'flex', 'done'].includes(r.state))
  const others = rows.filter((r) => !planned.includes(r))
  const doneCount = planned.filter((r) => r.state === 'done').length
  const refresh = async (p) => { await p; setHabits(await listHabits()) }
  const badActive = habits.filter((h) => h.kind === 'bad' && h.status === 'active')
  const pct = planned.length ? Math.round((100 * doneCount) / planned.length) : 0

  return (
    <>
      <h2>Today <span className="muted small">{t}</span></h2>
      {planned.length > 0 ? (
        <div className="deadline">
          <div className="bar"><i style={{ width: `${pct}%`, background: 'var(--accent)' }} /></div>
          <small>{doneCount}/{planned.length} done{doneCount === planned.length ? ' 🎉' : ''}</small>
        </div>
      ) : (
        <p className="muted">Nothing planned today.</p>
      )}
      <ul className="today-list">
        {planned.map(({ h, state }) => <TodayRow key={h.id} habit={h} state={state} onChange={refresh} />)}
      </ul>
      {on('badHabits') && badActive.length > 0 && (
        <>
          <h3>Bad habits</h3>
          <ul className="today-list">
            {badActive.map((h) => <BadHabitRow key={h.id} habit={h} habits={habits} onChange={refresh} />)}
          </ul>
        </>
      )}
      {others.length > 0 && (
        <details className="others">
          <summary>Other habits ({others.length})</summary>
          <ul className="today-list">
            {others.map(({ h, state }) => <TodayRow key={h.id} habit={h} state={state} onChange={refresh} />)}
          </ul>
        </details>
      )}
    </>
  )
}
