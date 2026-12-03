import { useState } from 'react'
import { redirectUrl, supabase } from '../lib/supabase.js'
import { authRedirectError } from '../auth.jsx'

// Turn Supabase's messages into something a friend understands.
function friendly(message = '') {
  if (/signups? not allowed|user not found|not allowed for otp/i.test(message))
    return 'This account hasn’t been invited yet. Ask the owner of the app to add you.'
  if (/rate limit|too many/i.test(message))
    return 'Too many login emails were requested. Wait a few minutes and try again.'
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return 'Can’t reach the server. Check your internet connection and try again.'
  if (/code verifier|both auth code/i.test(message))
    return 'Open the login link in the same browser where you asked for it.'
  return message
}

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState(
    authRedirectError ? { kind: 'error', text: friendly(authRedirectError) } : { kind: 'idle' }
  )

  async function sendLink(e) {
    e.preventDefault()
    setStatus({ kind: 'busy' })
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      // Invite-only: never create an account from the login page.
      options: { shouldCreateUser: false, emailRedirectTo: redirectUrl() },
    })
    setStatus(error
      ? { kind: 'error', text: friendly(error.message) }
      : { kind: 'sent', text: `Check your inbox: we sent a login link to ${email.trim()}.` })
  }

  async function google() {
    setStatus({ kind: 'busy' })
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl() },
    })
    if (error) setStatus({ kind: 'error', text: friendly(error.message) })
  }

  return (
    <div className="login">
      <h1>🌱 Habit Tracker</h1>
      <p className="muted">Sign in to see your habits. Access is by invitation only.</p>

      <button className="btn google" onClick={google} disabled={status.kind === 'busy'}>
        <span aria-hidden="true">G</span> Continue with Google
      </button>

      <div className="or"><span>or</span></div>

      <form onSubmit={sendLink} className="form">
        <label>Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button className="btn primary" type="submit" disabled={status.kind === 'busy'}>
          {status.kind === 'busy' ? 'Sending…' : 'Email me a login link'}
        </button>
      </form>

      {status.kind === 'sent' && <p className="notice">{status.text} Open it in this same browser.</p>}
      {status.kind === 'error' && <p className="notice error">{status.text}</p>}
    </div>
  )
}
