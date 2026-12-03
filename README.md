# Habit tracker

Personal habit tracker for a few friends: recurring habits, calendars, streaks, notes and share links.

- **Front end:** React 18, Vite, HashRouter, plain CSS, supabase-js
- **Backend:** Supabase (Auth with magic link + Google, Postgres with row-level security)
- **Hosting:** GitHub Pages via GitHub Actions ([deploy.yml](.github/workflows/deploy.yml)), plus a keep-alive job

## Run locally

```bash
npm install
npm run dev
```

Without `.env.local` the app runs in local mode (no login, data in the browser).
To use Supabase, copy `.env.example` to `.env.local` and follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
