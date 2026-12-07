import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { createHabit, getHabit, listHabits, updateHabit, STATUSES } from '../data/habitsStore.js'
import { SCHEDULE_TYPES, WEEKDAY_LABELS, addYear, defaultSchedule, sameSchedule } from '../data/schedule.js'
import { useSettings } from '../settings.jsx'

const ICONS = ['⭐', '🏃', '📚', '💧', '🧘', '🥗', '💤', '✍️', '🎸', '💪', '🚴', '🧹']
const BAD_ICONS = ['🚬', '🍺', '📱', '🍔', '🍬', '☕', '🎮', '💸', '🛋️', '🌙', '🍷', '😤']
const COLORS = ['#6c63ff', '#ef476f', '#d62839', '#ffa62b', '#06d6a0', '#118ab2', '#8d6a9f', '#444444']
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo))

export default function HabitForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { on } = useSettings()
  const [params] = useSearchParams()
  const editing = Boolean(id)
  const newBad = !editing && params.get('kind') === 'bad'
  const [form, setForm] = useState({
    name: '', description: '', objective: '', icon: newBad ? BAD_ICONS[0] : ICONS[0],
    color: newBad ? '#d62839' : COLORS[0], status: 'active',
    category: '', partner: { name: '', email: '' }, skipped: [],
    kind: newBad ? 'bad' : 'good',
    // Bad habits: the schedule holds the fixed cheat days (none by default).
    schedule: newBad ? { ...defaultSchedule(), type: 'none' } : defaultSchedule(),
    cheatBudget: { count: 0, period: 'week' },
    cost: { money: 0, currency: '€', minutes: 0 },
    replacementId: null,
    shareable: !newBad, // bad habits start private
  })
  const [allHabits, setAllHabits] = useState([])
  const [original, setOriginal] = useState(null)
  const [endTouched, setEndTouched] = useState(editing)
  const [loading, setLoading] = useState(editing)
  const [categories, setCategories] = useState([])

  useEffect(() => {
    listHabits().then((hs) => {
      setAllHabits(hs)
      setCategories([...new Set(hs.map((h) => h.category).filter(Boolean))].sort())
    })
  }, [])

  useEffect(() => {
    if (!editing) return
    getHabit(id).then((h) => {
      if (h) { setForm(h); setOriginal(h) }
      setLoading(false)
    })
  }, [id, editing])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setPartner = (k) => (e) => setForm({ ...form, partner: { ...form.partner, [k]: e.target.value } })
  const sch = form.schedule
  const setSched = (patch) => setForm({ ...form, schedule: { ...sch, ...patch } })
  const toggleDay = (d) =>
    setSched({ weekdays: sch.weekdays.includes(d) ? sch.weekdays.filter((x) => x !== d) : [...sch.weekdays, d] })
  const bad = form.kind === 'bad'
  const setNested = (k, patch) => setForm({ ...form, [k]: { ...form[k], ...patch } })
  // Hide feature-gated recurrence types when off (but keep the current one visible).
  // "times per" is for good habits; bad habits use the cheat budget instead.
  const types = SCHEDULE_TYPES
    .filter((t) => (bad ? !t.good : !t.bad))
    .filter((t) => !t.feature || on(t.feature) || sch.type === t.value)
  const icons = bad ? BAD_ICONS : ICONS

  // Custom "not possible" days only make sense for the schedule they were picked on.
  const scheduleChanged = original && !sameSchedule(original.schedule, sch)
  const hasCustomDays = (original?.skipped.length ?? 0) > 0

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) return
    if (sch.type === 'weekly' && sch.weekdays.length === 0) return
    const fields = {
      name: form.name.trim(), description: form.description, objective: form.objective,
      icon: form.icon, color: form.color, schedule: sch,
      category: form.category.trim(),
      partner: { name: form.partner.name.trim(), email: form.partner.email.trim() },
      kind: form.kind,
      ...(bad ? {
        cheatBudget: form.cheatBudget,
        cost: { money: Number(form.cost.money) || 0, currency: form.cost.currency || '€', minutes: Number(form.cost.minutes) || 0 },
        replacementId: form.replacementId || null,
        shareable: form.shareable,
      } : {}),
    }
    const saved = editing
      ? await updateHabit(id, { ...fields, status: form.status, ...(scheduleChanged ? { skipped: [] } : {}) })
      : await createHabit(fields)
    navigate(`/habit/${saved.id}`)
  }

  if (loading) return <p>Loading…</p>

  return (
    <form className="form" onSubmit={submit}>
      <h2>{editing ? 'Edit' : 'New'} {bad ? 'bad habit' : 'habit'}</h2>
      {bad && <p className="muted small">Something you want to stop. Days count as clean unless you log a slip.</p>}

      <label>Name
        <input value={form.name} onChange={set('name')} required autoFocus />
      </label>
      <label>Description
        <textarea rows="3" value={form.description} onChange={set('description')} />
      </label>
      <label>{bad ? 'Goal' : 'Objective'}
        <input value={form.objective} onChange={set('objective')} placeholder={bad ? 'e.g. No smoking on weekdays' : 'e.g. 3 times a week'} />
      </label>
      {on('categories') && (
        <label>Category
          <input value={form.category} onChange={set('category')} list="categories" placeholder="e.g. Health, Learning" />
          <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      )}

      <fieldset className="sched">
        <legend>{bad ? 'Cheat days' : 'Recurrence'}</legend>
        {bad && <p className="muted small">Fixed days when a slip doesn’t count. You can also (or instead) give yourself a cheat budget below.</p>}
        <label>{bad ? 'Fixed cheat days' : 'Repeat'}
          <select value={sch.type} onChange={(e) => setSched({ type: e.target.value })}>
            {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        {sch.type === 'everyN' && (
          <label>Every how many days?
            <input type="number" min="2" max="365" value={sch.interval}
              onChange={(e) => setSched({ interval: clamp(e.target.value, 2, 365) })} />
          </label>
        )}

        {sch.type === 'weekly' && (
          <div>
            <div className="picker">
              {WEEKDAY_LABELS.map((l, d) => (
                <button type="button" key={l} className={`pick wd ${sch.weekdays.includes(d) ? 'on' : ''}`} onClick={() => toggleDay(d)}>{l}</button>
              ))}
            </div>
            {sch.weekdays.length === 0 && <p className="warn">Pick at least one weekday.</p>}
          </div>
        )}

        {sch.type === 'monthly' && (
          <label>Day of the month
            <input type="number" min="1" max="31" value={sch.monthDay}
              onChange={(e) => setSched({ monthDay: clamp(e.target.value, 1, 31) })} />
            <span className="muted small">In shorter months it falls on the last day.</span>
          </label>
        )}

        {sch.type === 'timesPer' && (
          <div className="row">
            <label>How many times
              <input type="number" min="1" max="31" value={sch.count}
                onChange={(e) => setSched({ count: clamp(e.target.value, 1, sch.period === 'week' ? 7 : 31) })} />
            </label>
            <label>Per
              <select value={sch.period} onChange={(e) => setSched({ period: e.target.value, count: e.target.value === 'week' ? Math.min(sch.count, 7) : sch.count })}>
                <option value="week">week (Mon–Sun)</option>
                <option value="month">month</option>
              </select>
            </label>
            <span className="muted small">Any days you like. A ✗ appears at the end of a period that missed the target.</span>
          </div>
        )}

        {bad && (
          <div className="row">
            <label>Cheat budget (free slips)
              <input type="number" min="0" max="31" value={form.cheatBudget.count}
                onChange={(e) => setNested('cheatBudget', { count: Math.min(31, Math.max(0, Number(e.target.value) || 0)) })} />
            </label>
            <label>Per
              <select value={form.cheatBudget.period} onChange={(e) => setNested('cheatBudget', { period: e.target.value })}>
                <option value="week">week (Mon–Sun)</option>
                <option value="month">month</option>
              </select>
            </label>
            <span className="muted small">Any days. 0 = no budget.</span>
          </div>
        )}

        <label>{bad ? 'Tracking starts on' : 'Starts on'}
          <input type="date" value={sch.startDate} onChange={(e) => {
            const startDate = e.target.value
            if (!startDate) return
            // Until the deadline is edited by hand it follows the start (+1 year);
            // it is also pushed forward if it would end up before the start.
            const follow = !endTouched || sch.endDate < startDate
            setSched({ startDate, ...(follow ? { endDate: addYear(startDate) } : {}) })
          }} />
        </label>
        <label>Deadline
          <input type="date" value={sch.endDate} min={sch.startDate} onChange={(e) => {
            if (!e.target.value) return
            setEndTouched(true)
            setSched({ endDate: e.target.value })
          }} />
          <span className="muted small">Default: one year after the start.</span>
        </label>

        {editing && hasCustomDays && (
          <p className={`warn ${scheduleChanged ? 'strong' : ''}`}>
            ⚠ This habit has {original.skipped.length} custom “not possible” date(s). If you change the recurrence, the custom dates will be reset.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>Icon</legend>
        <div className="picker">
          {[...new Set([...icons, form.icon])].map((i) => (
            <button type="button" key={i} className={`pick ${form.icon === i ? 'on' : ''}`} onClick={() => setForm({ ...form, icon: i })}>{i}</button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Color</legend>
        <div className="picker">
          {COLORS.map((c) => (
            <button type="button" key={c} aria-label={c} className={`pick swatch ${form.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setForm({ ...form, color: c })} />
          ))}
        </div>
      </fieldset>

      {bad && on('badSavings') && (
        <fieldset className="sched">
          <legend>Cost of a slip day (optional)</legend>
          <p className="muted small">Every clean day adds this to your “saved” total.</p>
          <div className="row">
            <label>Money
              <input type="number" min="0" step="0.01" value={form.cost.money}
                onChange={(e) => setNested('cost', { money: e.target.value })} />
            </label>
            <label>Currency
              <input className="short" value={form.cost.currency} maxLength="3"
                onChange={(e) => setNested('cost', { currency: e.target.value })} />
            </label>
            <label>Time (minutes)
              <input type="number" min="0" value={form.cost.minutes}
                onChange={(e) => setNested('cost', { minutes: e.target.value })} />
            </label>
          </div>
        </fieldset>
      )}

      {bad && on('badReplacement') && (
        <label>Replacement habit (do this instead)
          <select value={form.replacementId ?? ''} onChange={(e) => setForm({ ...form, replacementId: e.target.value || null })}>
            <option value="">— none —</option>
            {allHabits.filter((h) => h.kind !== 'bad' && h.status !== 'archived').map((h) => (
              <option key={h.id} value={h.id}>{h.icon} {h.name}</option>
            ))}
          </select>
        </label>
      )}

      {bad && (
        <label className="check-row">
          <input type="checkbox" checked={form.shareable} onChange={(e) => setForm({ ...form, shareable: e.target.checked })} />
          Allow sharing (share link and weekly summary). Off = private.
        </label>
      )}

      {on('partner') && (!bad || form.shareable) && (
        <fieldset className="sched">
          <legend>Accountability partner (optional)</legend>
          <label>Name<input value={form.partner.name} onChange={setPartner('name')} /></label>
          <label>Email<input type="email" value={form.partner.email} onChange={setPartner('email')} /></label>
        </fieldset>
      )}

      {editing && (
        <label>Status
          <select value={form.status} onChange={set('status')}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      )}

      <div className="actions">
        <button className="btn primary" type="submit">Save</button>
        <Link className="btn" to={editing ? `/habit/${id}` : bad ? '/bad' : '/'}>Cancel</Link>
      </div>
    </form>
  )
}
