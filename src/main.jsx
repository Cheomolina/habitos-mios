import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider, handleAuthRedirect } from './auth.jsx'
import { SettingsProvider } from './settings.jsx'
import './styles.css'

const render = () =>
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <HashRouter>
        <AuthProvider>
          <SettingsProvider>
            <App />
          </SettingsProvider>
        </AuthProvider>
      </HashRouter>
    </React.StrictMode>
  )

// Finish any login redirect (magic link / Google / invite) before the router starts.
handleAuthRedirect().catch(console.error).finally(render)
