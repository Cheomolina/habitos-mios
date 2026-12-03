import { createClient } from '@supabase/supabase-js'

// Configured from .env.local (dev) or GitHub repository variables (deploy).
// When they are missing the app runs in local mode: no login, data in localStorage.
const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        // PKCE returns logins as ?code=… (before the #), which works with HashRouter.
        // The default implicit flow puts tokens in the #, where HashRouter expects routes.
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null

// Where magic links and Google send the user back: the app's own URL, without query or hash.
export const redirectUrl = () => `${location.origin}${location.pathname}`
