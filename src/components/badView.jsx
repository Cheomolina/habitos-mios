import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSettings } from '../settings.jsx'
import { addUrge, logSlip, removeSlip, setDayLog, today } from '../data/habitsStore.js'
import { BAD_STATE_LABEL, TRIGGERS, badDayState, badStats, budgetLeft, formatMinutes } from '../data/badHabits.js'
import { NoteField } from './DayInputs.jsx'

const HATCH = 'repeating-linear-gradient(45deg, transparent 0 4px, rgba(128,128,128,.28) 4px 6px)'
const BG = {
  slip: 'color-mix(in srgb, #d62839 18%, transparent)',
  cheatUsed: 'color-mix(in srgb, #f5b301 26%, transparent)',
  cheat: 'color-mix(in srgb, #f5b301 14%, transparent)',
  clean: 'color-mix(in srgb, #06d6a0 10%, transparent)',
}

// Calendar cell style. One habit: colour by state. Several: red if any real slip,
// gold if any cheat day, otherwise plain.
export function badBg(habits, key) {
  const states = habits.map((h) => badDayState(h, key))
  if (habits.length === 1) {
    const s = states[0]
    if (s === 'paused') return { backgroundImage: HATCH }
    return BG[s] ? { background: BG[s] } : undefined
  }
  if (states.includes('slip')) return { background: BG.slip }
  if (states.includes('cheatUsed') || states.includes('cheat')) return { background: BG.cheat }
  return undefined
}

export function BadMark({ habit, state, compact = false }) {
  const sm = compact ? 'sm' : ''
  if (state === 'slip') return <span className={`cross ${sm}`} title={`${habit.name}: slip`}>✗</span>
  if (state === 'cheatUsed') return <span className={`cheat ${sm}`} title={`${habit.name}: cheat day used`}>🎉</span>
  if (state === 'paused') return <span className={`na ${sm}`} title={`${habit.name}: paused`}>⏸</span>
  return null
}

export function BadLegend() {
  return (
    <p className="legend muted small">
      <span className="swatch-mini" style={{ background: BG.clean }} /> clean ·{' '}
      <span className="cross sm">✗</span> slip · <span className="cheat sm">🎉</span> cheat day used ·{' '}
      <span className="swatch-mini" style={{ background: BG.cheat }} /> cheat day · <span className="na sm">⏸</span> paused.
      Days without a slip count as clean automatically.
    </p>
  )
}

export function BadStatsRow({ habit, full = false }) {
  const { on } = useSettings()
  const s = badStats(habit)
  const left = budgetLeft(habit)
  const { currency = '€' } = habit.cost ?? {}
  return (
    <div className="stats">
      <span className="stat">🧹 {s.streak} <small>day{s.streak === 1 ? '' : 's'} clean · best {s.best}</small></span>
      <span className="stat">✅ {s.cleanRate === null ? '—' : `${s.cleanRate}%`} <small>clean days</small></span>
      {left !== null && (
        <span className="stat">🎟 {left} <small>cheat{left === 1 ? '' : 's'} left this {habit.cheatBudget.period}</small></span>
      )}
      {full && <span className="stat">💪 {s.urges} <small>urge{s.urges === 1 ? '' : 's'} resisted</small></span>}
      {on('badSavings') && (s.saved.money > 0 || s.saved.minutes > 0) && (
        <span className="stat">
          💰 {s.saved.money > 0 && `${currency}${s.saved.money.toFixed(s.saved.money % 1 ? 2 : 0)}`}
          {s.saved.money > 0 && s.saved.minutes > 0 && ' · '}
          {s.saved.minutes > 0 && formatMinutes(s.saved.minutes)} <small>saved</small>
        </span>
      )}
    </div>
  )
}

// Shown after logging a slip (and when opening a slip day): no shame, just facts,
// the trigger tags, a note, and the replacement habit to try instead.
export function SlipPanel({ habit, dayKey, habits = [], apply, onClose }) {
  const { on } = useSettings()
  const [custom, setCustom] = useState('')
  const state = badDayState(habit, dayKey)
  const slip = habit.slips[dayKey]
  const s = badStats(habit)
  const replacement = on('badReplacement') && habit.replacementId && habits.find((h) => h.id === habit.replacementId)
  const urges = habit.urges[dayKey] ?? 0
  const log = habit.dayLog[dayKey] ?? {}

  const toggleTrigger = (t) => {
    const cur = slip?.triggers ?? []
    apply(logSlip(habit.id, dayKey, { triggers: cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t] }))
  }
  const triggerChoices = [...new Set([...TRIGGERS, ...(slip?.triggers ?? [])])]

  return (
    <div className="day-panel slip-panel">
      <h4>{dayKey} <span className="muted small">· {BAD_STATE_LABEL[state]}</span>
        {onClose && <button className="link" onClick={onClose} aria-label="Close">✕</button>}
      </h4>

      {state === 'slip' && (
        <p className="kind">
          {dayKey === today()
            ? <>Day 1 again, and that’s okay. Your best clean streak is <strong>{s.best} days</strong>, and it still counts.</>
            : <>Logged. Your best clean streak is <strong>{s.best} days</strong>.</>}
          {s.cleanRate !== null && <> You’ve been clean on <strong>{s.cleanRate}%</strong> of days.</>}
        </p>
      )}
      {state === 'cheatUsed' && <p className="kind">This one is covered by your cheat days. No harm done 🎉</p>}

      {replacement && state === 'slip' && (
        <p className="replacement">
          Next time, try instead: <Link to={`/habit/${replacement.id}`}>{replacement.icon} {replacement.name}</Link>
        </p>
      )}

      <div className="actions">
        {slip
          ? <button className="btn" onClick={() => apply(removeSlip(habit.id, dayKey))}>Undo slip</button>
          : state !== 'none' && state !== 'paused' && (
            <button className="btn danger" onClick={() => apply(logSlip(habit.id, dayKey))}>Log a slip on this day</button>
          )}
        <span className="urge-count">
          💪 Urges resisted: {urges}
          <button className="btn small-btn" onClick={() => apply(addUrge(habit.id, dayKey, 1))} aria-label="One more urge resisted">+</button>
          {urges > 0 && <button className="btn small-btn" onClick={() => apply(addUrge(habit.id, dayKey, -1))} aria-label="One less">−</button>}
        </span>
      </div>

      {slip && on('badTriggers') && (
        <div>
          <div className="muted small">What led to it?</div>
          <div className="picker">
            {triggerChoices.map((t) => (
              <button key={t} type="button" className={`chip ${slip.triggers?.includes(t) ? 'on' : ''}`} onClick={() => toggleTrigger(t)}>{t}</button>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { toggleTrigger(custom.trim()); setCustom('') } }}>
              <input className="trigger-input" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Other…" aria-label="Other trigger" />
            </form>
          </div>
        </div>
      )}

      {on('dayNotes') && (
        <NoteField key={`${habit.id}-${dayKey}`} value={log.note ?? ''}
          onSave={(note) => apply(setDayLog(habit.id, dayKey, { note }))} />
      )}
    </div>
  )
}

// Compact row for lists and the Today view: today's state + quick actions.
export function BadHabitRow({ habit, habits, onChange }) {
  const [open, setOpen] = useState(false)
  const t = today()
  const state = badDayState(habit, t)
  const urges = habit.urges[t] ?? 0
  const apply = async (p) => { await onChange(p) }

  return (
    <li className="today-row bad-row" style={{ '--c': habit.color }}>
      <div className="today-main">
        <span className="icon sm">{habit.icon}</span>
        <div className="grow">
          <Link to={`/habit/${habit.id}`}><strong>{habit.name}</strong></Link>
          <div className="muted small">
            {BAD_STATE_LABEL[state]} today
            {!habit.shareable && ' · 🔒 private'}
          </div>
        </div>
        <span className="small" title="Clean streak">🧹 {badStats(habit).streak}</span>
        <button className="btn small-btn" onClick={() => apply(addUrge(habit.id, t, 1))} title="I resisted an urge">
          💪 {urges || ''} Resisted
        </button>
        {habit.slips[t]
          ? <button className="btn small-btn" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Slip details'}</button>
          : <button className="btn small-btn danger" disabled={state === 'none' || state === 'paused'}
              onClick={async () => { await apply(logSlip(habit.id, t)); setOpen(true) }}>I slipped</button>}
      </div>
      {open && habit.slips[t] && (
        <SlipPanel habit={habit} dayKey={t} habits={habits} apply={apply} onClose={() => setOpen(false)} />
      )}
    </li>
  )
}
