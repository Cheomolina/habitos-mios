// Bad habits: things to stop. Every day is clean unless a slip is logged (past days
// count as clean automatically; slips can be added afterwards). Slips on a fixed cheat
// day (habit.schedule) or within the cheat budget (habit.cheatBudget) don't count.
import { today } from './habitsStore.js'
import { WEEKDAY_LABELS, addDays, isPaused, isScheduled, periodBounds } from './schedule.js'

export const TRIGGERS = ['Stress', 'Boredom', 'Social', 'Tired', 'Alcohol', 'Hungry', 'Sad', 'Phone']

// How bad a slip was: one candy (1) vs a few (2) vs the whole cookie box (3).
export const SLIP_LEVELS = [
  { level: 1, label: 'A little', hint: 'e.g. one candy' },
  { level: 2, label: 'Quite a bit', hint: 'e.g. a few' },
  { level: 3, label: 'Way too much', hint: 'e.g. the whole box' },
]
// Slips logged before levels existed count as level 1.
export const slipLevel = (habit, key) => {
  const l = Number(habit.slips[key]?.level)
  return l >= 1 && l <= 3 ? l : habit.slips[key] ? 1 : 0
}

export const isCheatDay =(habit, key) => habit.schedule.type !== 'none' && isScheduled(habit, key)

// Which slips the cheat budget covers: the first `count` slips of each week/month that
// don't already fall on a fixed cheat day. Cached per habit object (recomputed after edits).
const budgetCache = new WeakMap()
function budgetCovered(habit) {
  if (budgetCache.has(habit)) return budgetCache.get(habit)
  const covered = new Set()
  const { count = 0, period = 'week' } = habit.cheatBudget ?? {}
  if (count > 0) {
    const used = {}
    for (const d of Object.keys(habit.slips).sort()) {
      if (isCheatDay(habit, d) || isPaused(habit, d)) continue
      const p = periodBounds(d, period).start
      used[p] = (used[p] ?? 0) + 1
      if (used[p] <= count) covered.add(d)
    }
  }
  budgetCache.set(habit, covered)
  return covered
}

// 'slip'      -> a slip that counts (✗)
// 'cheatUsed' -> slip on a cheat day or covered by the budget (no harm)
// 'cheat'     -> fixed cheat day, not used
// 'clean'     -> past/today day without slip
// 'paused'    -> inside a pause        'none' -> outside tracking, or future
export function badDayState(habit, key) {
  const s = habit.schedule
  if (key < s.startDate || (s.endDate && key > s.endDate)) return 'none'
  if (isPaused(habit, key)) return 'paused'
  if (habit.slips[key]) return isCheatDay(habit, key) || budgetCovered(habit).has(key) ? 'cheatUsed' : 'slip'
  if (isCheatDay(habit, key)) return 'cheat'
  return key <= today() ? 'clean' : 'none'
}

export const BAD_STATE_LABEL = {
  slip: 'Slip', cheatUsed: 'Cheat day used', cheat: 'Cheat day', clean: 'Clean',
  paused: 'Paused', none: 'Not tracked',
}

// Clean streak = days since the last slip that counts (cheat days don't break it).
export function badStats(habit) {
  const s = habit.schedule
  const t = today()
  const end = s.endDate && s.endDate < t ? s.endDate : t
  let run = 0, best = 0, tracked = 0, realSlips = 0, slipFree = 0, urges = 0
  for (let k = s.startDate; k <= end; k = addDays(k, 1)) {
    const st = badDayState(habit, k)
    if (st === 'paused' || st === 'none') continue
    tracked++
    urges += habit.urges[k] ?? 0
    if (!habit.slips[k]) slipFree++
    if (st === 'slip') { realSlips++; run = 0 } else { run++; best = Math.max(best, run) }
  }
  const cost = habit.cost ?? {}
  return {
    streak: run,
    best,
    tracked,
    realSlips,
    cleanRate: tracked ? Math.round((100 * (tracked - realSlips)) / tracked) : null,
    urges,
    saved: { money: slipFree * (Number(cost.money) || 0), minutes: slipFree * (Number(cost.minutes) || 0) },
  }
}

// Cheat budget left in the week/month containing `key` (null = no budget).
export function budgetLeft(habit, key = today()) {
  const { count = 0, period = 'week' } = habit.cheatBudget ?? {}
  if (count <= 0) return null
  const { start, end } = periodBounds(key, period)
  const covered = budgetCovered(habit)
  let used = 0
  for (const d of covered) if (d >= start && d <= end) used++
  return Math.max(0, count - used)
}

// Patterns across all slips: most common triggers and weekdays.
export function insights(habit) {
  const triggers = {}
  const weekdays = Array(7).fill(0)
  const levels = [0, 0, 0]
  const dates = Object.keys(habit.slips)
  for (const d of dates) {
    levels[slipLevel(habit, d) - 1]++
    for (const t of habit.slips[d].triggers ?? []) triggers[t] = (triggers[t] ?? 0) + 1
    const [y, m, day] = d.split('-').map(Number)
    weekdays[new Date(y, m - 1, day).getDay()]++
  }
  const topTriggers = Object.entries(triggers).sort((a, b) => b[1] - a[1]).slice(0, 3)
  const max = Math.max(...weekdays)
  // Only worth saying when one weekday clearly stands out.
  const clear = max >= 2 && weekdays.filter((n) => n === max).length === 1
  const topDay = clear ? WEEKDAY_LABELS[weekdays.indexOf(max)] : null
  return { total: dates.length, levels, topTriggers, topDay, topDayCount: max }
}

export function formatMinutes(min) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export function describeCheats(habit) {
  const parts = []
  const s = habit.schedule
  if (s.type !== 'none') {
    const fixed = {
      daily: 'every day', everyN: `every ${s.interval} days`, monthly: `day ${s.monthDay} of each month`,
      weekly: `every ${[...s.weekdays].sort().map((d) => WEEKDAY_LABELS[d]).join(', ')}`,
    }[s.type]
    if (fixed) parts.push(`cheat day ${fixed}`)
  }
  const b = habit.cheatBudget ?? {}
  if (b.count > 0) parts.push(`${b.count} free slip${b.count > 1 ? 's' : ''} per ${b.period}`)
  return parts.length ? parts.join(' + ') : 'No cheat days'
}
