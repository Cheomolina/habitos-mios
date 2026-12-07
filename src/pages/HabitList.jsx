import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listHabits, updateHabit, STATUSES } from '../data/habitsStore.js'
import { useSettings } from '../settings.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import StatsRow from '../components/StatsRow.jsx'
import CategoryFilter, { useCategoryFilter } from '../components/CategoryFilter.jsx'

export default function HabitList() {
  const { on } = useSettings()
  const [habits, setHabits] = useState(null)
  const [filter, setFilter] = useState('active')
  const cat = useCategoryFilter()

  useEffect(() => { listHabits().then(setHabits) }, [])

  if (!habits) return <p>Loading…</p>

  const good = habits.filter((h) => h.kind !== 'bad')
  const byCat = cat.apply(good)
  const shown = filter === 'all' ? byCat : byCat.filter((h) => h.status === filter)

  async function setStatus(id, status) {
    await updateHabit(id, { status })
    setHabits(await listHabits())
  }

  return (
    <>
      <div className="filters">
        {['all', ...STATUSES].map((s) => (
          <button key={s} className={`chip ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}>
            {s} ({s === 'all' ? byCat.length : byCat.filter((h) => h.status === s).length})
          </button>
        ))}
      </div>
      <CategoryFilter habits={good} {...cat} />

      {shown.length === 0 && <p className="muted">No habits here yet.</p>}

      <div className="grid">
        {shown.map((h) => (
          <article key={h.id} className="card" style={{ '--c': h.color }}>
            <Link to={`/habit/${h.id}`} className="card-main">
              <div className="icon">{h.icon}</div>
              <div>
                <h3>{h.name}</h3>
                <p className="muted">{h.objective || 'No objective set'}</p>
              </div>
            </Link>
            <StatsRow habit={h} />
            {h.observations[0] && <p className="obs">“{h.observations[0].text}”</p>}
            <div className="card-foot">
              <StatusBadge status={h.status} />
              {on('categories') && h.category && <span className="tag">{h.category}</span>}
              <select value={h.status} onChange={(e) => setStatus(h.id, e.target.value)} aria-label="Change status">
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
