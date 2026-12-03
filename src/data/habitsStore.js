// Data layer. Two interchangeable backends behind the same async API:
//  * Supabase (when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set): one row per
//    habit in `habits`, protected by row-level security.
//  * Local (otherwise): localStorage, handy for development without a backend.
//
// Habit shape:
// { id, name, description, objective, icon, color,
//   observations: [{ id, text, date }],   // newest first
//   reportedDate: 'YYYY-MM-DD',           // day the habit was saved
//   checkins: ['YYYY-MM-DD'],             // days completed
//   schedule: {...},                      // see schedule.js
//   skipped: ['YYYY-MM-DD'],              // custom days marked "not possible"
//   pauses: [{ id, start, end }],         // paused date ranges
//   dayLog: { 'YYYY-MM-DD': { note, rating } },  // per-day note and mood/effort 1-5
//   category: string,
//   partner: { name, email },             // accountability partner
//   shareToken: uuid | null,              // read-only share link (Supabase only)
//   status: 'active' | 'done' | 'archived' }

import { defaultSchedule } from './schedule.js'
import { supabase } from '../lib/supabase.js'

export const STATUSES = ['active', 'done', 'archived']

const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`

// Local-time 'YYYY-MM-DD' (toISOString would use UTC and shift the day).
export const toKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => toKey(new Date())

// Fills in fields added after a habit was first saved.
const withDefaults = (h) => ({
  checkins: [],
  skipped: [],
  pauses: [],
  dayLog: {},
  observations: [],
  category: '',
  partner: { name: '', email: '' },
  shareToken: null,
  ...h,
  schedule: { ...defaultSchedule(h.schedule?.startDate ?? h.reportedDate), ...h.schedule },
})

// ─── Local backend (localStorage) ─────────────────────────────────────────────

const KEY = 'habit-tracker:habits:v1'

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* fall through to seed */
  }
  const seed = [
    {
      id: uid(), name: 'Morning run', description: '30 minutes of easy running before work.',
      objective: 'Run 3 times a week', icon: '🏃', color: '#ef476f',
      observations: [{ id: uid(), text: 'Felt great after the first week.', date: today() }],
      reportedDate: today(), status: 'active',
    },
    {
      id: uid(), name: 'Read', description: 'Read a few pages every evening.',
      objective: 'Finish one book per month', icon: '📚', color: '#118ab2',
      observations: [], reportedDate: today(), status: 'active',
    },
  ]
  write(seed)
  return seed
}

function write(habits) {
  localStorage.setItem(KEY, JSON.stringify(habits))
}

const local = {
  async list() { return read() },
  async get(id) { return read().find((h) => h.id === id) ?? null },
  async insert(habit) { write([habit, ...read()]); return habit },
  async update(id, patch) {
    const habits = read().map((h) => (h.id === id ? { ...h, ...patch } : h))
    write(habits)
    return habits.find((h) => h.id === id) ?? null
  },
  async remove(id) { write(read().filter((h) => h.id !== id)) },
  async replaceAll(habits) { write(habits); return habits },
}

// ─── Supabase backend ─────────────────────────────────────────────────────────

const RENAME = { reportedDate: 'reported_date', dayLog: 'day_log', shareToken: 'share_token' }
const BACK = Object.fromEntries(Object.entries(RENAME).map(([a, b]) => [b, a]))
const COLUMNS = new Set([
  'id', 'name', 'description', 'objective', 'icon', 'color', 'category', 'status', 'reportedDate',
  'schedule', 'checkins', 'skipped', 'pauses', 'dayLog', 'observations', 'partner', 'shareToken',
])
// user_id is never sent: the database fills it with auth.uid() and RLS checks it.
const toRow = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([k]) => COLUMNS.has(k)).map(([k, v]) => [RENAME[k] ?? k, v]))
const fromRow = ({ user_id: _u, created_at: _c, updated_at: _up, ...row }) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [BACK[k] ?? k, v]))

function check({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

const remote = {
  async list() {
    return check(await supabase.from('habits').select('*').order('created_at', { ascending: false })).map(fromRow)
  },
  async get(id) {
    const res = await supabase.from('habits').select('*').eq('id', id).maybeSingle()
    if (res.error?.code === '22P02') return null // not a valid uuid → not found
    const row = check(res)
    return row ? fromRow(row) : null
  },
  async insert(habit) {
    return fromRow(check(await supabase.from('habits').insert(toRow(habit)).select().single()))
  },
  async update(id, patch) {
    return fromRow(check(await supabase.from('habits').update(toRow(patch)).eq('id', id).select().single()))
  },
  async remove(id) {
    check(await supabase.from('habits').delete().eq('id', id))
  },
  // Import: delete this user's habits, then insert the file's habits with fresh ids
  // (so the same file can't collide with someone else's rows) and no share links.
  async replaceAll(habits) {
    const { data: { user } } = await supabase.auth.getUser()
    check(await supabase.from('habits').delete().eq('user_id', user.id))
    if (habits.length === 0) return []
    const rows = habits.map((h) => toRow({ ...h, id: uid(), shareToken: null }))
    return check(await supabase.from('habits').insert(rows).select()).map(fromRow)
  },
}

const db = supabase ? remote : local

// ─── Public API (same for both backends) ──────────────────────────────────────

export async function listHabits() {
  return (await db.list()).map(withDefaults)
}

export async function getHabit(id) {
  const h = await db.get(id)
  return h ? withDefaults(h) : null
}

export async function createHabit(data) {
  const habit = withDefaults({
    name: '', description: '', objective: '', icon: '⭐', color: '#6c63ff',
    ...data,
    id: uid(),
    observations: [],
    checkins: [],
    skipped: [],
    pauses: [],
    dayLog: {},
    schedule: data.schedule ?? defaultSchedule(),
    reportedDate: today(),
    status: 'active',
  })
  return withDefaults(await db.insert(habit))
}

// id is never changed, so the name can be edited freely.
export async function updateHabit(id, patch) {
  const { id: _ignored, ...safe } = patch
  const h = await db.update(id, safe)
  return h ? withDefaults(h) : null
}

// Mark / unmark a habit as done on a given day ('YYYY-MM-DD').
export async function toggleCheckin(id, date) {
  const habit = await getHabit(id)
  if (!habit) return null
  const set = new Set(habit.checkins ?? [])
  set.has(date) ? set.delete(date) : set.add(date)
  return updateHabit(id, { checkins: [...set].sort() })
}

// Mark / unmark a day as "not possible". Skipping a day also clears its check-in.
export async function toggleSkip(id, date) {
  const habit = await getHabit(id)
  if (!habit) return null
  const skipped = new Set(habit.skipped)
  if (skipped.has(date)) {
    skipped.delete(date)
    return updateHabit(id, { skipped: [...skipped].sort() })
  }
  skipped.add(date)
  return updateHabit(id, {
    skipped: [...skipped].sort(),
    checkins: habit.checkins.filter((d) => d !== date),
  })
}

// Merge a note and/or rating into a day's log; empty values are removed.
export async function setDayLog(id, date, patch) {
  const habit = await getHabit(id)
  if (!habit) return null
  const entry = { ...habit.dayLog[date], ...patch }
  if (!entry.note) delete entry.note
  if (!entry.rating) delete entry.rating
  const dayLog = { ...habit.dayLog }
  if (Object.keys(entry).length) dayLog[date] = entry
  else delete dayLog[date]
  return updateHabit(id, { dayLog })
}

export async function addPause(id, start, end) {
  const habit = await getHabit(id)
  if (!habit) return null
  const pauses = [...habit.pauses, { id: uid(), start, end }].sort((a, b) => a.start.localeCompare(b.start))
  return updateHabit(id, { pauses })
}

export async function removePause(id, pauseId) {
  const habit = await getHabit(id)
  if (!habit) return null
  return updateHabit(id, { pauses: habit.pauses.filter((p) => p.id !== pauseId) })
}

// Replace every habit of the current user (used by import).
export async function replaceAll(habits) {
  return (await db.replaceAll(habits.map(withDefaults))).map(withDefaults)
}

export async function deleteHabit(id) {
  await db.remove(id)
}

export async function addObservation(id, text) {
  const habit = await getHabit(id)
  if (!habit) return null
  const obs = { id: uid(), text, date: today() }
  return updateHabit(id, { observations: [obs, ...habit.observations] })
}

export async function removeObservation(id, obsId) {
  const habit = await getHabit(id)
  if (!habit) return null
  return updateHabit(id, { observations: habit.observations.filter((o) => o.id !== obsId) })
}
