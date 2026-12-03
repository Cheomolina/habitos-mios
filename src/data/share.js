// Read-only share links. Only calendar data is shared — never notes, ratings,
// observations or partner info.
//  * Supabase: the habit gets a random share_token; the shared page reads it live through
//    the `shared_habit` SQL function. Regenerating the token revokes old links.
//  * Local mode: a snapshot of the habit encoded in the URL itself.
import { supabase } from '../lib/supabase.js'
import { today, updateHabit } from './habitsStore.js'

const base = () => `${location.origin}${location.pathname}#/shared/`

function encodeHabit(h) {
  const data = {
    n: h.name, i: h.icon, c: h.color, o: h.objective, s: h.schedule,
    k: h.checkins, x: h.skipped, p: h.pauses.map(({ start, end }) => ({ start, end })), at: today(),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  let bin = ''
  bytes.forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeHabit(str) {
  try {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'))
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
    return toShared({ name: d.n, icon: d.i, color: d.c, objective: d.o, schedule: d.s, checkins: d.k, skipped: d.x, pauses: d.p }, d.at)
  } catch {
    return null
  }
}

const toShared = (d, sharedOn = null) => ({
  id: 'shared', name: d.name, icon: d.icon, color: d.color, objective: d.objective, schedule: d.schedule,
  checkins: d.checkins ?? [], skipped: d.skipped ?? [], pauses: d.pauses ?? [], dayLog: {}, sharedOn,
})

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Returns { habit, url }, creating the token the first time.
export async function getShareLink(habit) {
  if (!supabase) return { habit, url: base() + encodeHabit(habit) }
  const h = habit.shareToken ? habit : await updateHabit(habit.id, { shareToken: crypto.randomUUID() })
  return { habit: h, url: base() + h.shareToken }
}

// New token: every link sent so far stops working.
export async function regenerateShareLink(habit) {
  return getShareLink(await updateHabit(habit.id, { shareToken: crypto.randomUUID() }))
}

export async function stopSharing(habit) {
  return updateHabit(habit.id, { shareToken: null })
}

// For the shared page: token (Supabase) or encoded snapshot (local). null = invalid.
export async function loadShared(param) {
  if (supabase && UUID.test(param)) {
    const { data, error } = await supabase.rpc('shared_habit', { token: param })
    return error || !data ? null : toShared(data)
  }
  return decodeHabit(param)
}
