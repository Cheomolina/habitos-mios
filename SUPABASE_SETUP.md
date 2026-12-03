# Supabase setup (accounts: magic link + Google, invite-only)

Until `.env.local` exists the app runs in **local mode** (no login, data in this browser).
Follow these steps once to switch it to real accounts.

## 1. Create the project

1. Go to <https://supabase.com>, sign in and create a **new project** (free tier is fine).
   Pick a region close to you and save the database password somewhere safe.
2. In **Project Settings → API**, copy:
   - **Project URL**
   - **anon / public** key

   Never copy the `service_role` key into the app: it bypasses all security.

## 2. Create the tables and security rules

**SQL Editor → New query** → paste the whole of
[`supabase/migrations/20261127000000_init.sql`](supabase/migrations/20261127000000_init.sql) → **Run**.

That creates `habits`, `app_settings`, `user_settings`, the row-level security policies,
the `is_admin()` check and the `shared_habit()` function for share links.

<details><summary>Alternative: Supabase CLI</summary>

```powershell
npx supabase login
npx supabase init
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```
</details>

## 3. Auth settings (Authentication in the dashboard)

**Sign In / Providers → General**
- Turn **off** “Allow new users to sign up”. This makes the app invite-only, for magic
  links *and* Google.

**Sign In / Providers → Email**
- Keep **Email** enabled. Magic links are part of it; no password is ever used.

**URL Configuration**
- **Site URL**: `http://localhost:5173` for now (change it to the GitHub Pages URL later).
- **Redirect URLs**: add both
  - `http://localhost:5173/**`
  - `https://cheomolina.github.io/habitos-mios/**`

  Logins can only come back to these addresses.

## 4. Google sign-in

1. In <https://console.cloud.google.com>: create a project → **APIs & Services → OAuth consent screen**
   (External, app name “Habit Tracker”, your email) → add yourself and friends as **test users**
   (or publish the app).
2. **Credentials → Create credentials → OAuth client ID** → *Web application*.
   - **Authorized JavaScript origins**: `http://localhost:5173` and `https://cheomolina.github.io`
   - **Authorized redirect URIs**: `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret** into Supabase:
   **Authentication → Sign In / Providers → Google** → enable → paste → Save.

A friend can use Google only if their Google email matches the email you added for them.

## 5. Add yourself and your friends

**Authentication → Users → Add user**, for each person:
- **Create new user**: their email, any long random password (it is never used), tick
  **Auto Confirm User**. They then sign in with a magic link or Google.
- or **Send invitation**: they get an email with a link that signs them in directly.

## 6. Make yourself admin

Only the admin sees the global feature switches in ⚙ Settings. In the **SQL Editor**:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
where email = 'YOUR-EMAIL';
```

Sign out and back in afterwards so your session picks it up. Users can’t change
`app_metadata` themselves, so nobody else can make themselves admin.

## 7. Connect the app

Create `.env.local` in the project folder (it is git-ignored), based on `.env.example`:

```
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

Restart `npm run dev`. You should now see the login page.

## 8. Move your local test data (optional)

1. Before creating `.env.local`: ⚙ Settings → **Export JSON**.
2. After signing in: ⚙ Settings → **Import JSON…** with that file.

## Good to know

- **Same browser**: open the magic link in the browser where you asked for it (the login
  uses PKCE, which keeps a secret in that browser).
- **Email limits**: Supabase’s built-in email only sends a few emails per hour. Fine for a
  few friends; for more (and for the automatic weekly summary) connect a free SMTP
  provider such as Resend under **Authentication → Emails → SMTP Settings**.
- **Free projects pause** after about a week without activity. The planned GitHub Actions
  keep-alive job will prevent that.
- **Who can see what**: each person only ever sees their own habits. Share links show one
  habit's calendar (no notes, ratings or observations) and can be revoked with
  “New link” or “Stop sharing”.
