// App settings + feature flags.
//  * Feature switches are global (app_settings table; only the admin can change them).
//  * summaryEmail is personal (user_settings table).
// Locally both live in localStorage. Reads are synchronous from a cache, because the
// schedule/stats code checks flags in loops; loadSettings() fills the cache from Supabase.
import { supabase } from '../lib/supabase.js'

const KEY = 'habit-tracker:settings:v1'

export const FEATURES = [
  { key: 'today', label: 'Quick "Today" view', description: 'A page listing only what is planned today, with one-tap check-off.' },
  { key: 'streaks', label: 'Streaks', description: 'Current and best run of planned days (or weeks/months) completed in a row.' },
  { key: 'completion', label: 'Completion rate', description: 'Done ÷ planned so far, per habit.' },
  { key: 'deadline', label: 'Deadline progress', description: 'Progress bar towards the deadline: goals done vs. time elapsed.' },
  { key: 'dayNotes', label: 'Notes on a specific day', description: 'Attach a note to any calendar day.' },
  { key: 'rating', label: 'Mood / effort rating', description: 'Rate each day from 1 to 5.' },
  { key: 'timesPerWeek', label: 'Times per week / month', description: 'Recurrence option "X times per week or month, any days".' },
  { key: 'pause', label: 'Pause a habit', description: 'Date ranges (e.g. holidays) where nothing is planned.' },
  { key: 'categories', label: 'Categories', description: 'Group habits (Health, Learning…) and filter by category.' },
  { key: 'weeklySummary', label: 'Weekly summary email', description: 'Summary of the week, ready to copy or email. Automatic sending comes later.' },
  { key: 'partner', label: 'Accountability partner', description: 'Share a read-only link to a habit with a partner.' },
  { key: 'exportImport', label: 'Data export & import', description: 'Download all habits as JSON, or restore them from a file.' },
  { key: 'badHabits', label: 'Bad habits', description: 'A separate section for habits to stop: log slips, cheat days and budget, clean streaks.' },
  { key: 'badTriggers', label: 'Bad habits · triggers', description: 'Tag what led to a slip (stress, boredom…) and see the patterns.' },
  { key: 'badSavings', label: 'Bad habits · money & time saved', description: 'Cost of a slip day, turned into money and time saved on clean days.' },
  { key: 'badReplacement', label: 'Bad habits · replacement habit', description: 'Link a good habit to do instead, suggested after a slip.' },
]

const defaults = () => ({
  features: Object.fromEntries(FEATURES.map((f) => [f.key, true])),
  summaryEmail: '',
})

const merge = (base, s = {}) => ({ ...base, ...s, features: { ...base.features, ...(s.features ?? {}) } })

let cache = null

export function getSettings() {
  if (cache) return cache
  if (supabase) return (cache = defaults())
  try {
    cache = merge(defaults(), JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    cache = defaults()
  }
  return cache
}

// Fetch from Supabase (no-op locally). Errors (e.g. signed out) fall back to defaults.
export async function loadSettings() {
  if (!supabase) return getSettings()
  const [app, mine] = await Promise.all([
    supabase.from('app_settings').select('features').eq('id', 1).maybeSingle(),
    supabase.from('user_settings').select('summary_email').maybeSingle(),
  ])
  cache = merge(defaults(), {
    features: app.data?.features ?? {},
    summaryEmail: mine.data?.summary_email ?? '',
  })
  return cache
}

// Updates the cache at once and persists in the background.
export function saveSettings(patch) {
  cache = merge(getSettings(), patch)
  if (!supabase) {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } else {
    persist(patch, cache).catch((e) => console.error('Saving settings failed:', e))
  }
  return cache
}

async function persist(patch, s) {
  if (patch.features) {
    // RLS rejects this for non-admins; the UI only offers it to the admin.
    const { error } = await supabase.from('app_settings').update({ features: s.features }).eq('id', 1)
    if (error) throw error
  }
  if ('summaryEmail' in patch) {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('user_settings').upsert({ user_id: user.id, summary_email: s.summaryEmail })
    if (error) throw error
  }
}

export const featureOn = (key) => getSettings().features[key] !== false
