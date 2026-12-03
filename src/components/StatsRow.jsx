import { useSettings } from '../settings.jsx'
import { completionRate, deadlineProgress, streaks } from '../data/stats.js'

// Streak, completion rate and deadline progress, each shown only if its feature is on.
export default function StatsRow({ habit }) {
  const { on } = useSettings()
  const items = []

  if (on('streaks')) {
    const s = streaks(habit)
    items.push(
      <span key="s" className="stat" title={`Best: ${s.best} ${s.unit}`}>
        🔥 {s.current} <small>{s.unit} streak · best {s.best}</small>
      </span>
    )
  }
  if (on('completion')) {
    const r = completionRate(habit)
    items.push(<span key="c" className="stat">✅ {r === null ? '—' : `${r}%`} <small>completion</small></span>)
  }
  if (on('deadline')) {
    const d = deadlineProgress(habit)
    if (d) {
      const goalPct = d.total ? Math.round((100 * d.done) / d.total) : 0
      items.push(
        <div key="d" className="deadline" title={`${d.timePct}% of the time to the deadline has passed`}>
          <div className="bar">
            <i style={{ width: `${goalPct}%`, background: habit.color }} />
            <b style={{ left: `${d.timePct}%` }} />
          </div>
          <small>
            {d.done}/{d.total} goals · {d.daysLeft > 0 ? `${d.daysLeft} days left` : 'deadline reached'}
          </small>
        </div>
      )
    }
  }
  return items.length ? <div className="stats">{items}</div> : null
}
