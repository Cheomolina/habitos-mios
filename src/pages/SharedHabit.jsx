import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { loadShared } from '../data/share.js'
import { dayState, describeSchedule } from '../data/schedule.js'
import MonthGrid from '../components/MonthGrid.jsx'
import StatsRow from '../components/StatsRow.jsx'
import { Legend, Mark, bgFor } from '../components/dayView.jsx'
import { BadLegend, BadMark, BadStatsRow, badBg } from '../components/badView.jsx'
import { badDayState, describeCheats } from '../data/badHabits.js'

// Public page (no login needed): read-only calendar of one shared habit.
export default function SharedHabit() {
  const { data } = useParams()
  const [habit, setHabit] = useState(undefined)

  useEffect(() => { loadShared(data).then(setHabit) }, [data])

  if (habit === undefined) return <p>Loading…</p>
  if (!habit) return <p>This share link is invalid, or the owner stopped sharing this habit.</p>

  if (habit.kind === 'bad') {
    return (
      <section className="detail" style={{ '--c': habit.color }}>
        <p className="muted small">Read-only view{habit.sharedOn ? ` · snapshot from ${habit.sharedOn}` : ' · live'}</p>
        <div className="detail-head">
          <div className="icon big">{habit.icon}</div>
          <div>
            <h2>{habit.name}</h2>
            <span className="muted">Habit to stop · {describeCheats(habit)}</span>
          </div>
        </div>
        <BadStatsRow habit={habit} />
        {habit.objective && <p><strong>Goal:</strong> {habit.objective}</p>}
        <MonthGrid
          dayStyle={(key) => badBg([habit], key)}
          renderDay={(key) => <BadMark habit={habit} state={badDayState(habit, key)} dayKey={key} />}
        />
        <BadLegend color={habit.color} />
      </section>
    )
  }

  return (
    <section className="detail" style={{ '--c': habit.color }}>
      <p className="muted small">
        Read-only view{habit.sharedOn ? ` · snapshot from ${habit.sharedOn}` : ' · live'}
      </p>
      <div className="detail-head">
        <div className="icon big">{habit.icon}</div>
        <div>
          <h2>{habit.name}</h2>
          <span className="muted">{describeSchedule(habit.schedule)} · until {habit.schedule.endDate}</span>
        </div>
      </div>
      <StatsRow habit={habit} />
      {habit.objective && <p><strong>Objective:</strong> {habit.objective}</p>}
      <MonthGrid
        dayStyle={(key) => bgFor([habit], key)}
        renderDay={(key) => <Mark habit={habit} state={dayState(habit, key)} />}
      />
      <Legend color={habit.color} />
    </section>
  )
}
