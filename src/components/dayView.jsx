import { dayState } from '../data/schedule.js'

const tint = (c, pct = 28) => `color-mix(in srgb, ${c} ${pct}%, transparent)`
const HATCH = 'repeating-linear-gradient(45deg, transparent 0 4px, rgba(128,128,128,.28) 4px 6px)'

// Cell style.
// - Fixed-day habits: planned days get the habit colour as background; several habits
//   are stacked as horizontal bands. Not-possible / paused = hatched.
// - "Times per" habits aren't tied to a day, so they never colour the background: days
//   of a period that still needs doing get a dashed outline instead (habit colour; grey
//   when several such habits overlap — their colours then show as dashed dots).
export function bgFor(habits, key) {
  const states = habits.map((h) => [h, dayState(h, key)])
  const style = {}

  const colors = states
    .filter(([h, s]) => h.schedule.type !== 'timesPer' && ['planned', 'missed', 'done'].includes(s))
    .map(([h]) => tint(h.color))
  if (colors.length > 0) {
    const step = 100 / colors.length
    const stops = colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`)
    style.backgroundImage = `linear-gradient(to bottom, ${stops.join(', ')})`
  } else if (states.some(([, s]) => s === 'skipped' || s === 'paused')) {
    style.backgroundImage = HATCH
  }

  const flex = states.filter(([, s]) => s === 'flex').map(([h]) => h.color)
  if (flex.length > 0) {
    style.border = `2px dashed ${flex.length === 1 ? flex[0] : 'var(--muted)'}`
  }

  return Object.keys(style).length ? style : undefined
}

// ✓ done, ✗ planned but not done, – not possible, ⏸ paused. Nothing for the rest.
export function Mark({ habit, state, compact = false }) {
  const sm = compact ? 'sm' : ''
  if (state === 'done')
    return <span className={`check ${sm}`} style={{ background: habit.color }} title={`${habit.name}: done`}>✓</span>
  if (state === 'missed')
    return <span className={`cross ${sm}`} title={`${habit.name}: not done`}>✗</span>
  if (state === 'skipped')
    return <span className={`na ${sm}`} style={{ borderColor: habit.color }} title={`${habit.name}: not possible`}>–</span>
  if (state === 'paused')
    return <span className={`na ${sm}`} title={`${habit.name}: paused`}>⏸</span>
  // On the general calendar, show which "times per" habits could still be done that day.
  if (state === 'flex' && compact)
    return <span className="flex-dot" style={{ borderColor: habit.color }} title={`${habit.name}: any day this period`} />
  return null
}

export function Legend({ color = '#888' }) {
  return (
    <p className="legend muted small">
      Coloured background = planned on that day · <span className="flex-box" style={{ borderColor: color }} /> dashed outline = “X times per week/month”, any of these days ·<span className="check sm" style={{ background: color }}>✓</span> done ·{' '}
      <span className="cross sm">✗</span> not achieved · <span className="na sm">–</span> not possible · <span className="na sm">⏸</span> paused
    </p>
  )
}
