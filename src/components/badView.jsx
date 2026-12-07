import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSettings } from '../settings.jsx'
import { addUrge, logSlip, removeSlip, setDayLog, today, updateHabit } from '../data/habitsStore.js'
import {
  BAD_STATE_LABEL, SLIP_LEVELS, TRIGGERS, badDayState, badStats, budgetLeft, formatMinutes, slipLevel,
} from '../data/badHabits.js'
import { NoteField } from './DayInputs.jsx'

const HATCH = 'repeating-linear-gradient(45deg, transparent 0 4px, rgba(128,128,128,.28) 4px 6px)'
const BG = {
  slip: 'color-mix(in srgb, #d62839 18%, transparent)',
  cheatUsed: 'color-mix(in srgb, #f5b301 26%, transparent)',
  cheat: 'color-mix(in srgb, #f5b301 14%, transparent)',
  clean: 'color-mix(in srgb, #06d6a0 10%, transparent)',
}

// Every slipped day (counted or covered by cheat days) is a shade of the habit's colour:
// level 1 light → level 3 dark. The mark tells them apart: ✗ counts, 🎟 was covered by a cheat day.
const SLIP_SHADE = [0, 22, 48, 82]
export const slipBg = (color, level) => ({
  background: `color-mix(in srgb, ${color || '#d62839'} ${SLIP_SHADE[level]}%, transparent)`,
  ...(level === 3 ? { color: '#fff' } : {}),
})

// Calendar cell style.
//  * One habit: colour by state, slip days shaded by level.
//  * Several habits: one vertical band per habit that slipped that day, each in its own
//    colour and level shade, so overlapping habits stay visible. Else gold for cheat days.
export function badBg(habits, key) {
  const states = habits.map((h) => badDayState(h, key))
  if (habits.length === 1) {
    const [h] = habits
    const s = states[0]
    if (s === 'paused') return { backgroundImage: HATCH }
    if (s === 'slip' || s === 'cheatUsed') return slipBg(h.color, slipLevel(h, key))
    return BG[s] ? { background: BG[s] } : undefined
  }
  const slipped = habits.filter((h, i) => states[i] === 'slip' || states[i] === 'cheatUsed')
  if (slipped.length === 1) return slipBg(slipped[0].color, slipLevel(slipped[0], key))
  if (slipped.length > 1) {
    const w = 100 / slipped.length
    const bands = slipped.map((h, i) => {
      const c = slipBg(h.color, slipLevel(h, key)).background
      return `${c} ${(i * w).toFixed(2)}% ${((i + 1) * w).toFixed(2)}%`
    })
    // White day number only when the band behind it (the first) is dark.
    return { background: `linear-gradient(90deg, ${bands.join(', ')})`, ...(slipLevel(slipped[0], key) === 3 ? { color: '#fff' } : {}) }
  }
  if (states.includes('cheat')) return { background: BG.cheat }
  return undefined
}

// Global calendar: the icon of each habit that slipped that day (faded + 🎟 if a cheat
// day covered it), so you can tell which band is which.
export function HabitSlipIcons({ habits, dayKey }) {
  return (
    <span className="slip-icons">
      {habits.map((h) => {
        const st = badDayState(h, dayKey)
        if (st === 'paused') return <span key={h.id} className="na sm" title={`${h.name}: paused`}>⏸</span>
        if (st !== 'slip' && st !== 'cheatUsed') return null
        const lvl = SLIP_LEVELS[slipLevel(h, dayKey) - 1]
        const covered = st === 'cheatUsed'
        return (
          <span key={h.id} className={`slip-icon ${covered ? 'covered' : ''}`}
            title={`${h.name}: ${covered ? 'covered by a cheat day' : 'slip'} (${lvl.label.toLowerCase()})`}>
            {h.icon}{covered && <small>🎟</small>}
          </span>
        )
      })}
    </span>
  )
}

// Legend for the global calendar: which colour is which habit.
export function HabitColorLegend({ habits }) {
  return (
    <p className="legend muted small">
      {habits.map((h) => (
        <span key={h.id} className="legend-habit">
          {SLIP_LEVELS.map((l) => <span key={l.level} className="swatch-mini" style={slipBg(h.color, l.level)} />)}
          {' '}{h.icon} {h.name}
        </span>
      ))}
      <br />
      Light → dark: a little → way too much. Several slips on one day split the day into bands.
      Faded icon with 🎟 = covered by a cheat day. <span className="swatch-mini" style={{ background: BG.cheat }} /> cheat day.
    </p>
  )
}

export function BadMark({ habit, state, dayKey, compact = false }) {
  const sm = compact ? 'sm' : ''
  const lvl = dayKey && SLIP_LEVELS[slipLevel(habit, dayKey) - 1]
  const what = lvl ? ` (${lvl.label.toLowerCase()})` : ''
  if (state === 'slip') return <span className={`cross ${sm}`} title={`${habit.name}: slip${what}`}>✗</span>
  if (state === 'cheatUsed') return <span className={`cheat ${sm}`} title={`${habit.name}: cheat day used${what}`}>🎟</span>
  if (state === 'paused') return <span className={`na ${sm}`} title={`${habit.name}: paused`}>⏸</span>
  return null
}

export function BadLegend({ color = '#d62839' }) {
  return (
    <p className="legend muted small">
      <span className="swatch-mini" style={{ background: BG.clean }} /> clean ·{' '}
      <span className="cross sm">✗</span> slip:{' '}
      {SLIP_LEVELS.map((l) => (
        <span key={l.level} title={l.label}>
          <span className="swatch-mini" style={slipBg(color, l.level)} />{' '}
        </span>
      ))}
      a little → way too much (<span className="cheat sm">🎟</span> = covered by a cheat day) ·{' '}
      <span className="swatch-mini" style={{ background: BG.cheat }} /> cheat day · <span className="na sm">⏸</span> paused.
      Days without a slip count as clean automatically.
    </p>
  )
}

// Add or remove a slip on any day, past or future. A day outside the tracked range
// first moves the start (or the deadline) to it, after asking. Paused days can't
// take slips. Returns the updated habit, or null when nothing changed.
export async function toggleSlipDay(habit, key) {
  if (habit.slips[key]) return removeSlip(habit.id, key)
  if (badDayState(habit, key) === 'paused') return null
  const s = habit.schedule
  if (key < s.startDate || (s.endDate && key > s.endDate)) {
    const before = key < s.startDate
    const msg = before
      ? `Tracking starts on ${s.startDate}. Start tracking from ${key} instead?\nThe days in between will count as clean unless you log slips.`
      : `Tracking ends on ${s.endDate}. Move the end to ${key}?`
    if (!confirm(msg)) return null
    await updateHabit(habit.id, { schedule: { ...s, ...(before ? { startDate: key } : { endDate: key }) } })
  }
  return logSlip(habit.id, key)
}

// "How bad was it?" — three levels, each shown in its calendar shade.
export function LevelPicker({ habit, dayKey, apply }) {
  const current = slipLevel(habit, dayKey)
  return (
    <div>
      <div className="muted small">How bad was it?</div>
      <div className="picker level-picker">
        {SLIP_LEVELS.map((l) => (
          <button key={l.level} type="button" className={`chip level ${current === l.level ? 'on' : ''}`}
            onClick={() => apply(logSlip(habit.id, dayKey, { level: l.level }))} title={l.hint}>
            <span className="swatch-mini" style={slipBg(habit.color, l.level)} /> {l.label}
            <span className="muted small"> · {l.hint}</span>
          </button>
        ))}
      </div>
    </div>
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
      {state === 'cheatUsed' && <p className="kind">This one is covered by your cheat days, so it doesn’t count against you 🎟</p>}

      {replacement && state === 'slip' && (
        <p className="replacement">
          Next time, try instead: <Link to={`/habit/${replacement.id}`}>{replacement.icon} {replacement.name}</Link>
        </p>
      )}

      <div className="actions">
        {slip
          ? <button className="btn" onClick={() => apply(removeSlip(habit.id, dayKey))}>Undo slip</button>
          : state !== 'paused' && (
            <button className="btn danger" onClick={async () => { const h = await toggleSlipDay(habit, dayKey); if (h) apply(Promise.resolve(h)) }}>
              Log a slip on this day
            </button>
          )}
        <span className="urge-count">
          💪 Urges resisted: {urges}
          <button className="btn small-btn" onClick={() => apply(addUrge(habit.id, dayKey, 1))} aria-label="One more urge resisted">+</button>
          {urges > 0 && <button className="btn small-btn" onClick={() => apply(addUrge(habit.id, dayKey, -1))} aria-label="One less">−</button>}
        </span>
      </div>

      {slip && <LevelPicker habit={habit} dayKey={dayKey} apply={apply} />}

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
          : <button className="btn small-btn danger" disabled={state === 'paused'}
              onClick={async () => { const h = await toggleSlipDay(habit, t); if (h) { await apply(Promise.resolve(h)); setOpen(true) } }}>I slipped</button>}
      </div>
      {open && habit.slips[t] && (
        <SlipPanel habit={habit} dayKey={t} habits={habits} apply={apply} onClose={() => setOpen(false)} />
      )}
    </li>
  )
}
