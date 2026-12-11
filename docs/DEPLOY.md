# Deploy Followup (public product)

## 1. Database (Postgres for production)

Local development can keep SQLite (`DATABASE_URL="file:./prisma/dev.db"`).

For Vercel / any multi-instance host, use **Neon** or **Supabase Postgres**:

1. Create a free Neon project and copy the connection string.
2. In [`prisma/schema.prisma`](../prisma/schema.prisma) change:

```prisma
datasource db {
  provider = "postgresql"
}
```

3. Install the Postgres adapter:

```bash
npm install @prisma/adapter-pg pg
npm uninstall @prisma/adapter-better-sqlite3 better-sqlite3
```

4. Update [`src/lib/prisma.ts`](../src/lib/prisma.ts) to use `PrismaPg` from `@prisma/adapter-pg` with `process.env.DATABASE_URL`.
5. Set `DATABASE_URL` to the Neon URL, then:

```bash
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0_init/migration.sql
npx prisma migrate deploy
npx prisma generate
```

6. Export local SQLite data if needed (your existing user rows) and import into Postgres with a one-off script or Prisma seed.

## 2. Vercel

1. Push the repo and import it in Vercel.
2. Set environment variables:

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | Neon Postgres URL |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID` | Google OAuth client ID |
| `AUTH_GOOGLE_SECRET` | **New** secret (rotate the one shared in chat) |
| `AUTH_URL` / `NEXTAUTH_URL` | `https://your-domain.com` |
| `HOME_ADDRESS` | Optional fallback only |

3. Add Google redirect URI: `https://your-domain.com/api/auth/callback/google`
4. Deploy. Confirm `/`, `/privacy`, `/terms`, and `/app` work.

## 3. Google OAuth verification (`gmail.readonly`)

Sensitive scope — required before anyone outside your test users can connect Gmail:

1. OAuth consent screen → External → add app name, support email, logo.
2. Scopes: `openid`, `email`, `profile`, `https://www.googleapis.com/auth/gmail.readonly`
3. Links: Privacy `https://your-domain.com/privacy`, Terms `https://your-domain.com/terms`
4. Record a short demo video: sign-in → consent → date-range sync → applications appear
5. Submit for verification. Until approved, add testers under Audience.

## 4. Security checklist

- [ ] Rotate `AUTH_GOOGLE_SECRET` before going public
- [ ] Confirm account delete in Settings removes user data
- [ ] Confirm APIs return 401 when logged out
- [ ] Never log tokens or email bodies in production
