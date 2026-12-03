import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { getSettings, loadSettings, saveSettings } from './data/settingsStore.js'
import { useAuth } from './auth.jsx'

const SettingsContext = createContext(null)

export function SettingsProvider({ children }) {
  const { enabled, loading, user } = useAuth()
  // Locally settings are ready at once; with Supabase they load per signed-in user.
  const [settings, setSettings] = useState(() => (enabled ? null : getSettings()))
  const userId = user?.id

  useEffect(() => {
    if (!enabled || loading) return
    // Signed out (login page, public share links): defaults, no network wait.
    if (!userId) { setSettings(getSettings()); return }
    let alive = true
    setSettings(null)
    loadSettings()
      .catch(() => getSettings())
      .then((s) => alive && setSettings(s))
    return () => { alive = false }
  }, [enabled, loading, userId])

  const update = useCallback((patch) => setSettings(saveSettings(patch)), [])

  if (!settings) return <p className="container muted">Loading…</p>
  const on = (key) => settings.features[key] !== false
  return <SettingsContext.Provider value={{ settings, update, on }}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)
