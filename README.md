# Followup

Multi-user job application tracker. Anyone can sign in with Google, sync job-related Gmail for a date range they choose, and keep status, notes and commute estimates in one place.

## Features

- Google sign-in (each user only sees their own data)
- Gmail sync for application / rejection / interview / offer emails (read-only, date-bounded)
- Manual add, edit, paste job URL
- Follow-up after 3 weeks with no reply
- Per-user home address for commute estimates
- Public landing page, Privacy and Terms

## Quick start (local)

```bash
npm install
cp .env.example .env
# fill AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET
npx prisma generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) → **Continue with Google** → `/app`.

### Google OAuth (local)

1. [Google Cloud Console](https://console.cloud.google.com/) → enable **Gmail API**
2. OAuth consent screen (External) → add yourself as a **test user** until the app is verified
3. Create Web client → redirect URI `http://localhost:3000/api/auth/callback/google`
4. Put Client ID / Secret in `.env`
5. **Rotate the client secret** if it was ever shared in chat before a public launch

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Marketing landing (signed-in users go to `/app`) |
| `/app` | Dashboard |
| `/app/settings` | Home address, Gmail reconnect, delete account |
| `/privacy` | Privacy policy |
| `/terms` | Terms of service |

## Environment

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection URL (pooled) |
| `DATABASE_URL_UNPOOLED` | Direct Neon Postgres URL for Prisma migrations |
| `AUTH_SECRET` | Auth.js secret |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth |
| `AUTH_URL` / `NEXTAUTH_URL` | Public site URL |
| `HOME_ADDRESS` | Fallback if user has not set an address |

## Production deploy

See [docs/DEPLOY.md](docs/DEPLOY.md) for Neon Postgres, Vercel, and Google **restricted scope** verification (`gmail.readonly`).

## Data model notes

- `JobApplication.userId` and `GmailEvent.userId` isolate tenants
- Gmail `messageId` is unique per user (`@@unique([userId, messageId])`)
- Deleting a user cascades applications, events, sessions and accounts

## Scripts

```bash
npm run dev
npm run build
npm run start
npx prisma studio
```
