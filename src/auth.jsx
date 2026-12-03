import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './lib/supabase.js'

// Error coming back from a login redirect (e.g. Google with an email that wasn't invited).
export let authRedirectError = ''

// Runs once before React renders, so HashRouter never sees login leftovers in the URL.
//  * ?code=… (PKCE: magic link or Google): supabase-js exchanges it while initialising;
//    getSession() waits for that. Then the query string is removed.
//  * #access_token=… (implicit flow, used by dashboard invite emails): set the session
//    by hand, because HashRouter would otherwise treat it as a route.
export async function handleAuthRedirect() {
  if (!supabase) return
  const query = new URLSearchParams(location.search)
  const hash = new URLSearchParams(location.hash.replace(/^#\/?/, ''))
  authRedirectError = query.get('error_description') || hash.get('error_description') || ''

  if (hash.get('access_token') && hash.get('refresh_token')) {
    const { error } = await supabase.auth.setSession({
      access_token: hash.get('access_token'),
      refresh_token: hash.get('refresh_token'),
    })
    if (error) authRedirectError = error.message
  }
  await supabase.auth.getSession()

  const dirty = query.has('code') || query.has('error') || hash.has('access_token') || hash.has('error')
  if (dirty) history.replaceState(null, '', `${location.pathname}#/`)
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const value = {
    enabled: Boolean(supabase), // false = local mode, no accounts
    loading,
    session,
    user: session?.user ?? null,
    // Admin is set in app_metadata (only via SQL / service key); everyone is admin locally.
    isAdmin: !supabase || session?.user?.app_metadata?.role === 'admin',
    signOut: () => supabase?.auth.signOut(),
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
