// Scheduling helpers. Dates are local 'YYYY-MM-DD' keys.
//
// habit.schedule = {
//   type: 'daily' | 'everyN' | 'weekly' | 'monthly' | 'timesPer',
//   interval: number,         // everyN: every N days
//   weekdays: number[],       // weekly: 0 = Sunday ... 6 = Saturday
//   monthDay: number,         // monthly: day of month (clamped to the month's last day)
//   count: number,            // timesPer: how many times...
//   period: 'week' | 'month', // ...per week (Mon–Sun) or calendar month, any days
//   startDate: 'YYYY-MM-DD',
//   endDate: 'YYYY-MM-DD'     // deadline, default = start + 1 year
// }
// habit.skipped = ['YYYY-MM-DD']          // custom days marked "not possible"
// habit.pauses  = [{ start, end }]        // paused ranges, nothing planned

import { today } from './habitsStore.js'
import { featureOn } from './settingsStore.js'

export const SCHEDULE_TYPES = [
  { value: 'daily', label: 'Every day' },
  { value: 'everyN', label: 'Every X days' },
  { value: 'weekly', label: 'Weekly (pick weekdays)' },
  { value: 'monthly', label: 'Monthly (day of month)' },
  { value: 'timesPer', label: 'X times per week / month (any days)', feature: 'timesPerWeek', good: true },
  // Bad habits only: no fixed cheat days (a cheat budget can still be set).
  { value: 'none', label: 'No fixed cheat days', bad: true },
]

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (y, m, d) => `${y}-${pad(m)}-${pad(d)}` // m is 1-based
const parts = (key) => key.split('-').map(Number)
const utc = (key) => { const [y, m, d] = parts(key); return Date.UTC(y, m - 1, d) }
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000)

export function addDays(key, n) {
  const [y, m, d] = parts(key)
  const dt = new Date(y, m - 1, d + n)
  return keyOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate())
}

// Same calendar day one year later (29 Feb -> 28 Feb in non-leap years).
export function addYear(key) {
  const [y, m, d] = parts(key)
  return keyOf(y + 1, m, Math.min(d, new Date(y + 1, m, 0).getDate()))
}

export const defaultSchedule = (startDate = today()) => ({
  type: 'daily', interval: 2, weekdays: [1], monthDay: 1, count: 3, period: 'week',
  startDate, endDate: addYear(startDate),
})

const inRange = (s, key) => key >= s.startDate && (!s.endDate || key <= s.endDate)

export const isPaused = (habit, key) =>
  featureOn('pause') && (habit.pauses ?? []).some((p) => key >= p.start && key <= p.end)

// Fixed-day schedules only ("times per" has no fixed days).
export function isScheduled(habit, key) {
  const s = habit.schedule
  if (!s || !inRange(s, key)) return false
  switch (s.type) {
    case 'daily':
      return true
    case 'everyN':
      return daysBetween(s.startDate, key) % Math.max(1, s.interval) === 0
    case 'weekly': {
      const [y, m, d] = parts(key)
      return s.weekdays.includes(new Date(y, m - 1, d).getDay())
    }
    case 'monthly': {
      const [y, m, d] = parts(key)
      return d === Math.min(s.monthDay, new Date(y, m, 0).getDate())
    }
    default:
      return false
  }
}

// For "times per" habits: the week (Mon–Sun) or month containing `key`, clipped to the
// habit's start/deadline, with how many times it was done and the target. The target
// shrinks if there are fewer available days (not skipped/paused) than the count.
// Week (Mon–Sun) or calendar month containing `key`.
export function periodBounds(key, period) {
  const [y, m, d] = parts(key)
  if (period === 'month') return { start: keyOf(y, m, 1), end: keyOf(y, m, new Date(y, m, 0).getDate()) }
  const start = addDays(key, -((new Date(y, m - 1, d).getDay() + 6) % 7))
  return { start, end: addDays(start, 6) }
}

export function periodOf(habit, key) {
  const s = habit.schedule
  let { start, end } = periodBounds(key, s.period)
  if (start < s.startDate) start = s.startDate
  if (s.endDate && end > s.endDate) end = s.endDate
  let done = 0
  let available = 0
  for (let k = start; k <= end; k = addDays(k, 1)) {
    if (habit.checkins.includes(k)) done++
    if (!habit.skipped.includes(k) && !isPaused(habit, k)) available++
  }
  return { start, end, done, target: Math.min(s.count, available) }
}

const isFlex = (habit) => habit.schedule.type === 'timesPer'

// 'skipped' -> marked as not possible   'paused' -> inside a pause
// 'done'    -> checked in               'missed' -> planned, past, not done (✗)
// 'planned' -> planned today or later   'flex'   -> "times per" period still open
// 'none'    -> nothing planned
export function dayState(habit, key) {
  if (habit.skipped?.includes(key)) return 'skipped'
  if (isPaused(habit, key)) return 'paused'
  if (habit.checkins?.includes(key)) return 'done'
  const s = habit.schedule
  if (!s || !inRange(s, key)) return 'none'
  const t = today()
  if (isFlex(habit)) {
    if (!featureOn('timesPerWeek')) return 'none'
    const p = periodOf(habit, key)
    if (p.done >= p.target) return 'none'
    if (p.end < t) return key === p.end ? 'missed' : 'none' // ✗ on the last day of a failed period
    return key >= t ? 'flex' : 'none'
  }
  if (isScheduled(habit, key)) return key < t ? 'missed' : 'planned'
  return 'none'
}

export const STATE_LABEL = {
  skipped: 'Not possible', paused: 'Paused', done: 'Done', missed: 'Planned, not done',
  planned: 'Planned', flex: 'Can be done this period', none: 'Nothing planned',
}

// The deadline is ignored: moving it doesn't change which days were picked as "not possible".
export const sameSchedule = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b))
function normalize({ endDate: _ignored, ...s }) {
  return { ...s, weekdays: [...(s.weekdays ?? [])].sort() }
}

export function describeSchedule(s) {
  switch (s?.type) {
    case 'daily': return 'Every day'
    case 'everyN': return `Every ${s.interval} days`
    case 'weekly': return `Weekly on ${[...s.weekdays].sort().map((d) => WEEKDAY_LABELS[d]).join(', ')}`
    case 'monthly': return `Monthly on day ${s.monthDay}`
    case 'timesPer': return `${s.count}× per ${s.period}`
    case 'none': return 'No fixed days'
    default: return 'No schedule'
  }
}
