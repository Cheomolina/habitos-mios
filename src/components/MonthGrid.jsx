import { useState } from 'react'
import { toKey, today } from '../data/habitsStore.js'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Generic month calendar (weeks start on Monday).
// renderDay(dateKey) -> content inside each cell; onDayClick(dateKey) optional.
export default function MonthGrid({ renderDay, onDayClick, selected, dayStyle }) {
  const [cursor, setCursor] = useState(() => {
    const n = new Date()
    return new Date(n.getFullYear(), n.getMonth(), 1)
  })

  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toKey(new Date(year, month, i + 1))),
  ]
  const shift = (n) => setCursor(new Date(year, month + n, 1))
  const t = today()

  return (
    <div className="cal">
      <div className="cal-head">
        <button className="btn" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <strong>{cursor.toLocaleString('en', { month: 'long', year: 'numeric' })}</strong>
        <button className="btn" onClick={() => shift(1)} aria-label="Next month">›</button>
        <button className="btn" onClick={() => { const n = new Date(); setCursor(new Date(n.getFullYear(), n.getMonth(), 1)) }}>Today</button>
      </div>
      <div className="cal-grid">
        {WEEKDAYS.map((d) => <div key={d} className="cal-wd">{d}</div>)}
        {cells.map((key, i) =>
          key ? (
            <button
              type="button"
              key={key}
              className={`cal-day ${key === t ? 'today' : ''} ${key === selected ? 'sel' : ''}`}
              style={dayStyle?.(key)}
              onClick={() => onDayClick?.(key)}
            >
              <span className="num">{Number(key.slice(8))}</span>
              {renderDay(key)}
            </button>
          ) : (
            <div key={`e${i}`} className="cal-day empty" />
          )
        )}
      </div>
    </div>
  )
}
