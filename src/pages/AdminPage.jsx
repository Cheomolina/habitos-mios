import { useRef, useState } from 'react'
import { FEATURES } from '../data/settingsStore.js'
import { listHabits, replaceAll, today } from '../data/habitsStore.js'
import { useSettings } from '../settings.jsx'
import { useAuth } from '../auth.jsx'

// Settings page. Everyone: account, personal summary email, export/import of their own
// habits. Admin only: the global feature switches.
export default function AdminPage() {
  const { settings, update, on } = useSettings()
  const { enabled, user, isAdmin } = useAuth()
  const [msg, setMsg] = useState('')
  const [email, setEmail] = useState(settings.summaryEmail)
  const fileRef = useRef(null)

  const setFeature = (key, value) => update({ features: { [key]: value } })
  const setAll = (value) => update({ features: Object.fromEntries(FEATURES.map((f) => [f.key, value])) })

  async function exportData() {
    const habits = await listHabits()
    const payload = { app: 'habit-tracker', version: 1, exportedAt: new Date().toISOString(), habits }
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `habit-tracker-${today()}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMsg(`Exported ${habits.length} habit(s).`)
  }

  async function importData(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const habits = Array.isArray(data) ? data : data.habits
      if (!Array.isArray(habits) || !habits.every((h) => h && typeof h.id === 'string' && typeof h.name === 'string'))
        throw new Error('This file does not contain a list of habits.')
      const current = (await listHabits()).length
      if (!confirm(`Replace your ${current} current habit(s) with the ${habits.length} habit(s) from "${file.name}"? This cannot be undone (export first if unsure).`)) return
      await replaceAll(habits)
      setMsg(`Imported ${habits.length} habit(s).`)
    } catch (err) {
      setMsg(`Import failed: ${err.message}`)
    }
  }

  return (
    <>
      <h2>⚙ Settings</h2>

      {enabled && (
        <>
          <h3>Account</h3>
          <p>Signed in as <strong>{user?.email}</strong>{isAdmin && <span className="tag">admin</span>}</p>
        </>
      )}

      {isAdmin && (
        <>
          <h3>Features <span className="muted small">(admin · applies to everyone)</span></h3>
          <div className="actions">
            <button className="btn" onClick={() => setAll(true)}>Enable all</button>
            <button className="btn" onClick={() => setAll(false)}>Disable all</button>
          </div>
          <ul className="features">
            {FEATURES.map((f) => (
              <li key={f.key}>
                <label className="switch">
                  <input type="checkbox" aria-label={f.label} checked={on(f.key)} onChange={(e) => setFeature(f.key, e.target.checked)} />
                  <span className="slider" />
                </label>
                <div>
                  <strong>{f.label}</strong>
                  <div className="muted small">{f.description}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="muted small">Turning a feature off only hides it; its data is kept and comes back when you turn it on again.</p>
        </>
      )}

      {on('weeklySummary') && (
        <>
          <h3>Weekly summary</h3>
          <label className="form-inline">Send my summary to
            <input type="email" value={email} placeholder="you@example.com"
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => email.trim() !== settings.summaryEmail && update({ summaryEmail: email.trim() })} />
          </label>
        </>
      )}

      {on('exportImport') && (
        <>
          <h3>My data</h3>
          <div className="actions">
            <button className="btn" onClick={exportData}>⬇ Export JSON</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>⬆ Import JSON…</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importData} />
          </div>
          <p className="muted small">
            Import replaces all of your current habits{enabled ? ' (other people’s habits are never touched)' : ''}.
          </p>
        </>
      )}
      {msg && <p className="notice">{msg}</p>}
    </>
  )
}
