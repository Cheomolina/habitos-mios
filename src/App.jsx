import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { useSettings } from './settings.jsx'
import HabitList from './pages/HabitList.jsx'
import HabitForm from './pages/HabitForm.jsx'
import HabitDetail from './pages/HabitDetail.jsx'
import CalendarPage from './pages/CalendarPage.jsx'
import BadHabitsPage from './pages/BadHabitsPage.jsx'
import TodayPage from './pages/TodayPage.jsx'
import SummaryPage from './pages/SummaryPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import SharedHabit from './pages/SharedHabit.jsx'
import LoginPage from './pages/LoginPage.jsx'

const Off = ({ name }) => (
  <p className="muted">“{name}” is turned off by the admin.</p>
)

// Shows failed saves/loads (e.g. network or permission errors) instead of failing silently.
function useGlobalError() {
  const [error, setError] = useState('')
  useEffect(() => {
    const onReject = (e) => setError(e.reason?.message ?? String(e.reason))
    window.addEventListener('unhandledrejection', onReject)
    return () => window.removeEventListener('unhandledrejection', onReject)
  }, [])
  return [error, setError]
}

export default function App() {
  const { on } = useSettings()
  const { enabled, loading, session, user, signOut } = useAuth()
  const location = useLocation()
  const [error, setError] = useGlobalError()
  const isShared = location.pathname.startsWith('/shared/')

  if (loading) return <p className="container muted">Loading…</p>

  // Share links are public; everything else needs a signed-in user (Supabase mode).
  if (enabled && !session) {
    return isShared
      ? (
        <>
          <header className="topbar"><span className="brand">🌱 Habit Tracker</span></header>
          <main className="container"><Routes><Route path="/shared/:data" element={<SharedHabit />} /></Routes></main>
        </>
      )
      : <LoginPage />
  }

  const nav = (to, label) => <NavLink to={to} end className="btn">{label}</NavLink>
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">🌱 Habit Tracker</Link>
        <nav className="nav">
          {on('today') && nav('/today', 'Today')}
          {nav('/', 'Habits')}
          {nav('/calendar', 'Calendar')}
          {on('badHabits') && nav('/bad', 'Bad habits')}
          {on('weeklySummary') && nav('/summary', 'Summary')}
          {nav('/settings', '⚙ Settings')}
          <Link to="/new" className="btn primary">+ New habit</Link>
          {enabled && (
            <button className="btn" onClick={signOut} title={user?.email}>Sign out</button>
          )}
        </nav>
      </header>
      {error && (
        <div className="notice error container" role="alert">
          Something went wrong: {error} <button className="link" onClick={() => setError('')}>Dismiss</button>
        </div>
      )}
      <main className="container">
        <Routes>
          <Route path="/" element={<HabitList />} />
          <Route path="/today" element={on('today') ? <TodayPage /> : <Off name="Today view" />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/bad" element={on('badHabits') ? <BadHabitsPage /> : <Off name="Bad habits" />} />
          <Route path="/summary" element={on('weeklySummary') ? <SummaryPage /> : <Off name="Weekly summary" />} />
          <Route path="/settings" element={<AdminPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/shared/:data" element={<SharedHabit />} />
          <Route path="/new" element={<HabitForm />} />
          <Route path="/habit/:id" element={<HabitDetail />} />
          <Route path="/habit/:id/edit" element={<HabitForm />} />
          <Route path="*" element={<p>Page not found. <Link to="/">Go home</Link></p>} />
        </Routes>
      </main>
    </>
  )
}
