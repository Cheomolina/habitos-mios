import { useState } from 'react'

// Mood / effort 1-5. Clicking the current value clears it.
export function RatingInput({ value, onChange }) {
  return (
    <div className="rating">
      <span className="small muted">Mood / effort</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} className={`star ${value >= n ? 'on' : ''}`}
          onClick={() => onChange(value === n ? null : n)} aria-label={`${n} of 5`}>★</button>
      ))}
    </div>
  )
}

// Note for a day; saved when the field loses focus. Give it a `key` per day so it resets.
export function NoteField({ value, onSave }) {
  const [v, setV] = useState(value)
  return (
    <textarea className="note" rows="2" placeholder="Note for this day…" value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== value && onSave(v.trim())} />
  )
}
