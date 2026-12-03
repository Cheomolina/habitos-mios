// Progress statistics derived from a habit's schedule and check-ins.
import { today } from './habitsStore.js'
import { addDays, daysBetween, isPaused, isScheduled, periodOf } from './schedule.js'

// One "unit" = a planned day (fixed schedules) or a period (times per week/month),
// from the start up to `until` (capped at the deadline).
// closed = the unit is over (in the past); ok = achieved.
export function units(habit, until) {
  const s = habit.schedule
  const t = today()
  const last = s.endDate && s.endDate < until ? s.endDate : until
  const out = []
  if (s.type === 'timesPer') {
    for (let k = s.startDate; k <= last; ) {
      const p = periodOf(habit, k)
      if (p.target > 0) out.push({ key: p.start, ok: p.done >= p.target, closed: p.end < t })
      k = addDays(p.end, 1)
    }
  } else {
    for (let k = s.startDate; k <= last; k = addDays(k, 1)) {
      if (!isScheduled(habit, k) || habit.skipped.includes(k) || isPaused(habit, k)) continue
      out.push({ key: k, ok: habit.checkins.includes(k), closed: k < t })
    }
  }
  return out
}

// Units that count so far: finished ones, plus the current one if already achieved.
const counted = (habit) => units(habit, today()).filter((u) => u.closed || u.ok)

export const unitName = (habit) =>
  habit.schedule.type === 'timesPer' ? (habit.schedule.period === 'month' ? 'months' : 'weeks') : 'days'

export function completionRate(habit) {
  const u = counted(habit)
  if (u.length === 0) return null
  return Math.round((100 * u.filter((x) => x.ok).length) / u.length)
}

export function streaks(habit) {
  let best = 0
  let run = 0
  for (const u of counted(habit)) {
    run = u.ok ? run + 1 : 0
    best = Math.max(best, run)
  }
  const unit = unitName(habit)
  return { current: run, best, unit: run === 1 ? unit.slice(0, -1) : unit }
}

export function deadlineProgress(habit) {
  const s = habit.schedule
  if (!s.endDate) return null
  const t = today()
  const all = units(habit, s.endDate)
  const span = Math.max(1, daysBetween(s.startDate, s.endDate))
  const elapsed = Math.min(span, Math.max(0, daysBetween(s.startDate, t)))
  return {
    done: all.filter((u) => u.ok).length,
    total: all.length,
    timePct: Math.round((100 * elapsed) / span),
    daysLeft: Math.max(0, daysBetween(t, s.endDate)),
  }
}

// Planned count inside [start, end] (for the weekly summary). null = not meaningful.
export function plannedIn(habit, start, end) {
  const s = habit.schedule
  if (s.type === 'timesPer') return s.period === 'week' ? periodOf(habit, start).target : null
  let n = 0
  for (let k = start; k <= end; k = addDays(k, 1)) {
    if (isScheduled(habit, k) && !habit.skipped.includes(k) && !isPaused(habit, k)) n++
  }
  return n
}
