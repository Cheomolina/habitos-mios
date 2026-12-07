import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listHabits, toggleCheckin, today } from '../data/habitsStore.js'
import { STATE_LABEL, dayState, describeSchedule } from '../data/schedule.js'
import { useSettings } from '../settings.jsx'
import MonthGrid from '../components/MonthGrid.jsx'
import { Legend, Mark, bgFor } from '../components/dayView.jsx'
import CategoryFilter, { useCategoryFilter } from '../components/CategoryFilter.jsx'

export default function CalendarPage() {
  const { on } = useSettings()
  const [habits, setHabits] = useState(null)
  const [day, setDay] = useState(today())
  const cat = useCategoryFilter()

  useEffect(() => { listHabits().then(setHabits) }, [])
  if (!habits) return <p>Loading…</p>

  // Archived habits are hidden from the general calendar.
  const good = habits.filter((h) => h.kind !== 'bad')
  const visible = cat.apply(good.filter((h) => h.status !== 'archived'))

  async function toggle(id) {
    await toggleCheckin(id, day)
    setHabits(await listHabits())
  }

  return (
    <>
      <h2>Calendar</h2>
      <CategoryFilter habits={good} {...cat} />
      <MonthGrid
        selected={day}
        onDayClick={setDay}
        dayStyle={(key) => bgFor(visible, key)}
        renderDay={(key) => (
          <span className="dots">
            {visible.map((h) => <Mark key={h.id} habit={h} state={dayState(h, key)} compact />)}
          </span>
        )}
      />
      <Legend />

      <h3>{day}</h3>
      {visible.length === 0 && <p className="muted">No habits yet. <Link to="/new">Create one</Link></p>}
      <ul className="day-list">
        {visible.map((h) => {
          const state = dayState(h, day)
          const log = h.dayLog[day]
          return (
            <li key={h.id}>
              <label style={{ '--c': h.color }}>
                <input type="checkbox" checked={h.checkins.includes(day)} disabled={state === 'skipped' || state === 'paused'} onChange={() => toggle(h.id)} />
                <span className="icon sm">{h.icon}</span>
                <Link to={`/habit/${h.id}`}>{h.name}</Link>
                <span className="muted small">
                  {describeSchedule(h.schedule)}{state !== 'none' && state !== 'done' && ` · ${STATE_LABEL[state]}`}
                  {on('rating') && log?.rating ? ` · ★${log.rating}` : ''}
                  {on('dayNotes') && log?.note ? ` · 📝 ${log.note}` : ''}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </>
  )
}
