import { copyText } from '../lib/clipboard.js'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addPause, listHabits, logSlip, removePause, removeSlip, today, updateHabit, STATUSES } from '../data/habitsStore.js'
import { SLIP_LEVELS, badDayState, describeCheats, insights } from '../data/badHabits.js'
import { getShareLink, regenerateShareLink, stopSharing } from '../data/share.js'
import { useSettings } from '../settings.jsx'
import { useAuth } from '../auth.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import MonthGrid from '../components/MonthGrid.jsx'
import { BadLegend, BadMark, BadStatsRow, SlipPanel, badBg } from '../components/badView.jsx'

// Detail page of a bad habit (rendered by HabitDetail when habit.kind === 'bad').
export default function BadHabitDetail({ habit, apply, onDelete }) {
  const { on } = useSettings()
  const { enabled } = useAuth()
  const [day, setDay] = useState(today())
  const [mode, setMode] = useState('slip')
  const [all, setAll] = useState([])
  const [pause, setPause] = useState({ start: today(), end: today() })
  const [copied, setCopied] = useState(false)

  useEffect(() => { listHabits().then(setAll) }, [])

  const id = habit.id
  const ins = insights(habit)
  const replacement = on('badReplacement') && habit.replacementId && all.find((h) => h.id === habit.replacementId)

  async function copyLink() {
    const { habit: h, url } = await getShareLink(habit)
    await apply(Promise.resolve(h))
    if (!(await copyText(url))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function makePrivate() {
    if (habit.shareToken && !confirm('Make private? Links you already sent will stop working.')) return
    let h = habit.shareToken ? await stopSharing(habit) : habit
    h = await updateHabit(h.id, { shareable: false })
    await apply(Promise.resolve(h))
  }

  return (
    <section className="detail" style={{ '--c': habit.color }}>
      <Link to="/bad" className="muted">← Bad habits</Link>
      <div className="detail-head">
        <div className="icon big">{habit.icon}</div>
        <div>
          <h2>{habit.name}</h2>
          <StatusBadge status={habit.status} /> <span className="tag">bad habit</span>{' '}
          {on('categories') && habit.category && <span className="tag">{habit.category}</span>}{' '}
          <span className="muted small">{habit.shareable ? '🔓 shareable' : '🔒 private'}</span>
        </div>
      </div>

      <BadStatsRow habit={habit} full />

      {habit.description && <p>{habit.description}</p>}
      <p><strong>Goal:</strong> {habit.objective || '—'}</p>
      <p>
        <strong>Cheat days:</strong> {describeCheats(habit)} · tracking from {habit.schedule.startDate} to {habit.schedule.endDate}
      </p>
      {replacement && (
        <p><strong>Instead, do:</strong> <Link to={`/habit/${replacement.id}`}>{replacement.icon} {replacement.name}</Link></p>
      )}

      <div className="actions">
        <Link className="btn" to={`/habit/${id}/edit`}>Edit</Link>
        <select value={habit.status} onChange={(e) => apply(updateHabit(id, { status: e.target.value }))} aria-label="Status">
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn danger" onClick={onDelete}>Delete</button>
      </div>

      <h3>Calendar</h3>
      <div className="mode">
        <button className={`chip ${mode === 'slip' ? 'on' : ''}`} onClick={() => setMode('slip')}>✗ Add / remove slip</button>
        <button className={`chip ${mode === 'details' ? 'on' : ''}`} onClick={() => setMode('details')}>📝 Day details</button>
      </div>
      <p className="muted small">
        {mode === 'slip'
          ? 'Click a day to log a slip, click it again to remove it. Set how bad it was below.'
          : 'Click a day to see it: how bad, triggers, urges resisted, notes.'}
      </p>
      <MonthGrid
        selected={day}
        onDayClick={(key) => {
          setDay(key)
          if (mode !== 'slip') return
          const st = badDayState(habit, key)
          if (habit.slips[key]) apply(removeSlip(id, key))
          else if (st !== 'none' && st !== 'paused') apply(logSlip(id, key))
        }}
        dayStyle={(key) => badBg([habit], key)}
        renderDay={(key) => (
          <>
            <BadMark habit={habit} state={badDayState(habit, key)} dayKey={key} />
            {(habit.urges[key] || (on('dayNotes') && habit.dayLog[key]?.note)) && (
              <span className="log">
                {habit.urges[key] ? `💪${habit.urges[key]}` : ''}
                {on('dayNotes') && habit.dayLog[key]?.note ? '📝' : ''}
              </span>
            )}
          </>
        )}
      />
      <BadLegend color={habit.color} />
      <SlipPanel habit={habit} dayKey={day} habits={all} apply={apply} />

      {ins.total > 0 && (
        <>
          <h3>Patterns</h3>
          <ul className="obs-list">
            <li>{ins.total} slip day{ins.total === 1 ? '' : 's'} logged in total.</li>
            <li>
              How bad:{' '}
              {SLIP_LEVELS.map((l, i) => (
                <span key={l.level}>
                  {i > 0 && ' · '}
                  <span className="swatch-mini" style={{ background: `color-mix(in srgb, ${habit.color} ${[22, 48, 82][i]}%, transparent)` }} />{' '}
                  {ins.levels[i]} {l.label.toLowerCase()}
                </span>
              ))}
            </li>
            {on('badTriggers') && ins.topTriggers.length > 0 && (
              <li>Most common triggers: {ins.topTriggers.map(([t, n]) => `${t} (${n})`).join(', ')}</li>
            )}
            {ins.topDay && ins.total >= 3 && <li>Slips happen most on <strong>{ins.topDay}</strong> ({ins.topDayCount}).</li>}
          </ul>
        </>
      )}

      {on('pause') && (
        <>
          <h3>Pauses</h3>
          <p className="muted small">Paused days aren't tracked at all (no clean days, no slips).</p>
          {habit.pauses.length > 0 && (
            <ul className="obs-list">
              {habit.pauses.map((p) => (
                <li key={p.id}>⏸ {p.start} → {p.end}
                  <button className="link" onClick={() => apply(removePause(id, p.id))} aria-label="Remove pause">✕</button>
                </li>
              ))}
            </ul>
          )}
          <form className="obs-form" onSubmit={(e) => {
            e.preventDefault()
            if (pause.end >= pause.start) apply(addPause(id, pause.start, pause.end))
          }}>
            <input type="date" value={pause.start} onChange={(e) => setPause({ ...pause, start: e.target.value })} aria-label="Pause start" />
            <input type="date" value={pause.end} min={pause.start} onChange={(e) => setPause({ ...pause, end: e.target.value })} aria-label="Pause end" />
            <button className="btn" type="submit">Add pause</button>
          </form>
        </>
      )}

      <h3>Privacy & sharing</h3>
      {habit.shareable ? (
        <>
          <p className="muted small">
            This bad habit can be shared and appears in your weekly summary. Shared views show clean days, slips and
            cheat days, never triggers, notes or urges.
          </p>
          <div className="actions">
            {on('partner') && <button className="btn" onClick={copyLink}>{copied ? 'Link copied ✓' : '🔗 Copy share link'}</button>}
            {on('partner') && enabled && habit.shareToken && (
              <button className="btn" onClick={async () => {
                if (confirm('Create a new link? Links you already sent will stop working.')) await apply(regenerateShareLink(habit).then((r) => r.habit))
              }}>New link</button>
            )}
            <button className="btn" onClick={makePrivate}>🔒 Make private</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted small">Private: no share link, and it's left out of the weekly summary.</p>
          <button className="btn" onClick={() => apply(updateHabit(id, { shareable: true }))}>🔓 Allow sharing</button>
        </>
      )}
    </section>
  )
}
