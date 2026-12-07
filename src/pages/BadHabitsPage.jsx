import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listHabits } from '../data/habitsStore.js'
import { badDayState } from '../data/badHabits.js'
import MonthGrid from '../components/MonthGrid.jsx'
import CategoryFilter, { useCategoryFilter } from '../components/CategoryFilter.jsx'
import { BadHabitRow, BadLegend, BadMark, BadStatsRow, badBg } from '../components/badView.jsx'

export default function BadHabitsPage() {
  const [habits, setHabits] = useState(null)
  const [showArchived, setShowArchived] = useState(false)
  const cat = useCategoryFilter()

  useEffect(() => { listHabits().then(setHabits) }, [])
  if (!habits) return <p>Loading…</p>

  const bad = cat.apply(habits.filter((h) => h.kind === 'bad'))
  const active = bad.filter((h) => h.status !== 'archived')
  const shown = showArchived ? bad : active
  const refresh = async (p) => { await p; setHabits(await listHabits()) }

  return (
    <>
      <div className="page-head">
        <h2>Bad habits</h2>
        <Link to="/new?kind=bad" className="btn primary">+ New bad habit</Link>
      </div>
      <p className="muted small">Days count as clean unless you log a slip. Forgot a few days? Add slips afterwards from the habit’s calendar.</p>
      <CategoryFilter habits={habits.filter((h) => h.kind === 'bad')} {...cat} />

      {bad.length === 0 && <p className="muted">No bad habits yet. <Link to="/new?kind=bad">Add the first one</Link>.</p>}

      <ul className="today-list">
        {shown.map((h) => <BadHabitRow key={h.id} habit={h} habits={habits} onChange={refresh} />)}
      </ul>
      {bad.length > active.length && (
        <button className="link" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? 'Hide archived' : `Show archived (${bad.length - active.length})`}
        </button>
      )}

      {active.length > 0 && (
        <>
          <h3>Overview</h3>
          <div className="grid">
            {active.map((h) => (
              <Link key={h.id} to={`/habit/${h.id}`} className="card" style={{ '--c': h.color }}>
                <div className="card-main"><div className="icon">{h.icon}</div><h3>{h.name}</h3></div>
                <BadStatsRow habit={h} />
              </Link>
            ))}
          </div>

          <h3>Calendar</h3>
          <MonthGrid
            dayStyle={(key) => badBg(active, key)}
            renderDay={(key) => (
              <span className="dots">
                {active.map((h) => <BadMark key={h.id} habit={h} state={badDayState(h, key)} dayKey={key} compact />)}
              </span>
            )}
          />
          <BadLegend />
        </>
      )}
    </>
  )
}
