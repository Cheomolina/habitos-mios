import { useState } from 'react'
import { useSettings } from '../settings.jsx'

// Shared category filter state: `apply` is a no-op when the feature is off.
export function useCategoryFilter() {
  const { on } = useSettings()
  const [category, setCategory] = useState('')
  const apply = (habits) => (on('categories') && category ? habits.filter((h) => h.category === category) : habits)
  return { category, setCategory, apply }
}

export default function CategoryFilter({ habits, category, setCategory }) {
  const { on } = useSettings()
  const cats = [...new Set(habits.map((h) => h.category).filter(Boolean))].sort()
  if (!on('categories') || cats.length === 0) return null
  return (
    <div className="filters">
      <span className="muted small">Category:</span>
      {['', ...cats].map((c) => (
        <button key={c || 'all'} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
          {c || 'any'}
        </button>
      ))}
    </div>
  )
}
