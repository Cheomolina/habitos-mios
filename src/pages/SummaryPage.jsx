import { copyText } from '../lib/clipboard.js'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listHabits, today } from '../data/habitsStore.js'
import { addDays, dayState } from '../data/schedule.js'
import { plannedIn, streaks } from '../data/stats.js'
import { useSettings } from '../settings.jsx'
import { badDayState, badStats } from '../data/badHabits.js'

const mondayOf = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return addDays(key, -((new Date(y, m - 1, d).getDay() + 6) % 7))
}

export default function SummaryPage() {
  const { settings, on } = useSettings()
  const [habits, setHabits] = useState(null)
  const [weeksBack, setWeeksBack] = useState(1) // 1 = last full week, 0 = this week
  const [copied, setCopied] = useState(false)

  useEffect(() => { listHabits().then(setHabits) }, [])
  if (!habits) return <p>Loading…</p>

  const start = addDays(mondayOf(today()), -7 * weeksBack)
  const end = addDays(start, 6)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))

  const rows = habits.filter((h) => h.status !== 'archived' && h.kind !== 'bad').map((h) => {
    const done = h.checkins.filter((k) => k >= start && k <= end).length
    const planned = plannedIn(h, start, end)
    const missed = days.filter((k) => dayState(h, k) === 'missed').length
    const ratings = days.map((k) => h.dayLog[k]?.rating).filter(Boolean)
    const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : null
    return { h, done, planned, missed, avg, streak: streaks(h) }
  })

  // Bad habits: only those allowed to be shared (private ones never appear here).
  const badRows = on('badHabits')
    ? habits.filter((h) => h.kind === 'bad' && h.shareable && h.status !== 'archived').map((h) => {
        const states = days.map((k) => badDayState(h, k))
        return {
          h,
          slips: states.filter((s) => s === 'slip').length,
          cheats: states.filter((s) => s === 'cheatUsed').length,
          clean: states.filter((s) => s === 'clean' || s === 'cheat').length,
          streak: badStats(h).streak,
        }
      })
    : []
  const hiddenBad = on('badHabits')
    ? habits.filter((h) => h.kind === 'bad' && !h.shareable && h.status !== 'archived').length
    : 0

  const totalDone = rows.reduce((a, r) => a + r.done, 0)
  const totalPlanned = rows.reduce((a, r) => a + (r.planned ?? 0), 0)

  const text = [
    `Habit summary — week ${start} to ${end}`,
    `Overall: ${totalDone} done / ${totalPlanned} planned`,
    '',
    ...rows.map((r) =>
      `${r.h.icon} ${r.h.name}: ${r.done}${r.planned !== null ? `/${r.planned}` : ''} done` +
      (r.missed ? `, ${r.missed} missed` : '') +
      (on('streaks') ? `, streak ${r.streak.current} ${r.streak.unit}` : '') +
      (on('rating') && r.avg ? `, avg mood ${r.avg}/5` : '')),
    ...(badRows.length ? ['', 'Bad habits:'] : []),
    ...badRows.map((r) =>
      `${r.h.icon} ${r.h.name}: ${r.clean} clean day(s), ${r.slips} slip(s)` +
      (r.cheats ? `, ${r.cheats} cheat day(s) used` : '') + `, clean streak ${r.streak} days`),
  ].join('\n')

  const mailto = `mailto:${settings.summaryEmail}?subject=${encodeURIComponent(`Habit summary ${start} – ${end}`)}&body=${encodeURIComponent(text)}`

  async function copy() {
    if (!(await copyText(text))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <h2>Weekly summary</h2>
      <div className="cal-head">
        <button className="btn" onClick={() => setWeeksBack(weeksBack + 1)} aria-label="Previous week">‹</button>
        <strong>{start} → {end}</strong>
        <button className="btn" disabled={weeksBack === 0} onClick={() => setWeeksBack(weeksBack - 1)} aria-label="Next week">›</button>
      </div>

      <table className="summary">
        <thead>
          <tr><th>Habit</th><th>Done</th><th>Missed</th>{on('streaks') && <th>Streak</th>}{on('rating') && <th>Avg mood</th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.h.id}>
              <td><Link to={`/habit/${r.h.id}`}>{r.h.icon} {r.h.name}</Link></td>
              <td>{r.done}{r.planned !== null && ` / ${r.planned}`}</td>
              <td>{r.missed || '—'}</td>
              {on('streaks') && <td>🔥 {r.streak.current} {r.streak.unit}</td>}
              {on('rating') && <td>{r.avg ? `★ ${r.avg}` : '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {(badRows.length > 0 || hiddenBad > 0) && (
        <>
          <h3>Bad habits</h3>
          {badRows.length > 0 && (
            <table className="summary">
              <thead><tr><th>Habit</th><th>Clean days</th><th>Slips</th><th>Cheats used</th><th>Clean streak</th></tr></thead>
              <tbody>
                {badRows.map((r) => (
                  <tr key={r.h.id}>
                    <td><Link to={`/habit/${r.h.id}`}>{r.h.icon} {r.h.name}</Link></td>
                    <td>{r.clean}</td><td>{r.slips || '—'}</td><td>{r.cheats || '—'}</td><td>🧹 {r.streak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {hiddenBad > 0 && <p className="muted small">🔒 {hiddenBad} private bad habit(s) not included.</p>}
        </>
      )}

      <div className="actions">
        <button className="btn" onClick={copy}>{copied ? 'Copied ✓' : 'Copy as text'}</button>
        {settings.summaryEmail
          ? <a className="btn primary" href={mailto}>✉ Email to {settings.summaryEmail}</a>
          : <span className="muted small">Set your email in the <Link to="/admin">admin panel</Link> to email it.</span>}
      </div>
      <p className="muted small">
        For now this opens your email app. Once the app is on Supabase, a pg_cron job + Edge Function will send it automatically every Sunday.
      </p>
    </>
  )
}
