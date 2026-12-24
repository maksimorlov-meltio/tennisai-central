# TennisAI API (real backend)

Express + Prisma + **PostgreSQL** backend for **authentication** and the
**trainings** domain, with **Gmail welcome emails** on signup. Auth and trainings
are real; the remaining domains (tournaments, teams, equipment, …) are still
mock-backed on the frontend (see [Migration status](#migration-status)).

## Stack
- **Express** — HTTP API (`/api/auth/*`, `/api/trainings/*`, `/api/health`)
- **Prisma + PostgreSQL** — real database. Dev/prod use the same engine (parity).
- **bcryptjs** (cost 12) — password hashing (never stored in plaintext)
- **jsonwebtoken** — stateless JWT sessions
- **helmet · express-rate-limit** — security headers + auth throttling
- **nodemailer** — Gmail welcome email

## First-time setup
Requires Docker (for a local Postgres) or any reachable Postgres.
```bash
cd server
npm install
cp .env.example .env           # a working local .env is already present
docker compose up -d           # start local Postgres (see docker-compose.yml)
npm run db:setup               # apply migrations + seed demo users & trainings
```
No Docker? Point `DATABASE_URL` in `.env` at any Postgres (e.g. a free Neon/Supabase
database), then run `npm run db:setup`.

## Run
```bash
npm run dev                    # http://localhost:4000  (auto-reload)   or: npm start
```
Then start the frontend (repo root `tennisai-central/`): `npm run dev`. The frontend
proxies `/api` → `http://localhost:4000` (see `vite.config.ts`); open http://localhost:5180.

## Quality gates
```bash
npm run typecheck              # tsc --noEmit
npm test                       # vitest (jwt unit tests)
```

## Security hardening (production)
- **`JWT_SECRET` is mandatory** and must be ≥ 32 chars in production — the process
  refuses to boot with a missing/default/short secret when `NODE_ENV=production`.
- Sign-in, sign-up, mail and one-time-link endpoints are **rate-limited** (the table is in `src/rateLimits.ts`).
- **helmet** sets security headers; **CORS** is locked to `APP_URL`.
- JSON body limit 1 MB; all input validated with **zod**; a global error handler
  never leaks internals (generic 500 in production).
- Graceful shutdown drains in-flight requests and disconnects Prisma on SIGTERM/SIGINT.

## Enabling real Gmail sending
By default the server **logs** the welcome email to the console (no credentials
needed). To send real email:
1. On the Gmail account, turn on **2-Step Verification**.
2. Google Account → Security → **App passwords** → create one for "Mail".
3. Put it in `server/.env`:
   ```
   GMAIL_USER="you@gmail.com"
   GMAIL_APP_PASSWORD="the 16-char app password"
   ```
4. Restart the server. Signups now send a real Gmail to the new user.

> The app password lives only in your local `.env` (gitignored). It is never
> committed and never leaves your machine.

## Email verification
Signup now sends a **verification link** (`APP_URL/verify-email?token=…`, a purpose-scoped
JWT valid 24h). **Login requires a verified email** (403 otherwise). `POST /auth/verify-email`
confirms it; `POST /auth/resend-verification` re-sends. Without Gmail configured, the link is
**logged to the server console** so the flow is fully testable in dev. Seeded demo users are
pre-verified. Set `APP_URL` to the real frontend origin in production so the link points there.

## Endpoints
| Method | Path                         | Auth   | Purpose                              |
|--------|------------------------------|--------|--------------------------------------|
| GET    | `/api/health`                | —      | Liveness + DB readiness              |
| POST   | `/api/auth/signup`           | —      | Create account → send verification link |
| POST   | `/api/auth/verify-email`     | —      | Confirm email from the link's token  |
| POST   | `/api/auth/resend-verification` | —   | Re-send the verification link        |
| POST   | `/api/auth/login`            | —      | Verify credentials (requires verified email) → JWT |
| POST   | `/api/auth/logout`           | —      | No-op (stateless JWT)                |
| GET    | `/api/auth/me`               | Bearer | Resolve current user from JWT        |
| GET    | `/api/trainings`             | Bearer | Trainings visible to the user        |
| GET    | `/api/trainings/:id`         | Bearer | One training (owner or participant)  |
| POST   | `/api/trainings`             | Bearer | Create (owned by current coach)      |
| PATCH  | `/api/trainings/:id`         | Bearer | Update (owner only)                  |
| DELETE | `/api/trainings/:id`         | Bearer | Delete (owner only)                  |
| POST   | `/api/trainings/:id/analysis`| Bearer | Generate + persist an AI summary     |
| GET    | `/api/tournaments`           | Bearer | Global tournament catalog            |
| GET    | `/api/player-tournaments`    | Bearer | Current user's tournament entries    |
| POST   | `/api/player-tournaments`    | Bearer | Register the user for a tournament   |
| PATCH  | `/api/player-tournaments/:id`| Bearer | Update entry status/notes (owner)    |
| GET    | `/api/teams` · `/:id`        | Bearer | Coach's teams (with members)         |
| POST   | `/api/teams`                 | Bearer | Create a team (owned by the coach)   |
| PATCH/DELETE | `/api/teams/:id`       | Bearer | Rename / delete (owner)              |
| POST/DELETE | `/api/teams/:id/members` | Bearer | Add / remove a player                |
| GET    | `/api/connections`           | Bearer | Requests involving the current user  |
| POST   | `/api/connections`           | Bearer | Send a request                       |
| PATCH  | `/api/connections/:id`       | Bearer | Approve/reject (recipient only)      |
| DELETE | `/api/connections/:id`       | Bearer | Revoke an active relationship        |
| GET    | `/api/users/directory`       | Bearer | Discoverable users for the lookup    |
| GET    | `/api/training-requests` · `/:id` | Bearer | Requests the user is party to   |
| POST   | `/api/training-requests`     | Bearer | Player requests a session            |
| POST   | `/api/training-requests/:id/{approve,reject,reschedule,cancel}` | Bearer | Coach acts (approve → calendar event) |
| GET    | `/api/calendar/events` · `/:id` | Bearer | Events (recurring → occurrences)  |
| POST/PATCH/DELETE | `/api/calendar/events` | Bearer | Create / update / delete an event |
| GET/POST | `/api/players/:id/finance` (+`/summary`) | Bearer | Finance entries (self only)   |
| GET    | `/api/players/:id/finance/expenses` | Bearer | Expense entries only, never income (view+ grant, or a linked coach; read-only) |
| GET    | `/api/coach/players`         | Bearer + `coach` | The coach's players and when each last logged something |
| GET/POST | `/api/players/:id/equipment` · PATCH/DELETE `/api/equipment/:id` | Bearer | Equipment (self) |
| GET | `/api/notifications` · PATCH `/:id/read` · `/read-all` | Bearer | Notifications (self)       |
| GET/PATCH | `/api/notification-preferences` | Bearer | Per-user notification settings   |
| GET/PATCH | `/api/me/profile`         | Bearer | View / update own profile            |
| POST/DELETE | `/api/me/photo`         | Bearer | Set / remove own profile photo (multipart, 5 MB, re-encoded server-side) |
| GET    | `/api/players/:id/photo`     | Bearer | The photo bytes, behind authorization (self, connected coach; a minor's only to their coach or a consented guardian) |
| PATCH  | `/api/finance/:id`           | Bearer | Update a finance entry (self only)   |
| GET    | `/api/catalogue`             | Bearer | Gear catalogue: filter, facet-select, sort, page (pageSize capped at 100) |
| GET    | `/api/catalogue/facets`      | Bearer | Facet counts + numeric min/max for the current filter |
| GET    | `/api/catalogue/:id`         | Bearer | One product + its spec (404 if inactive) |
| GET/POST | `/api/players/:id/string-setups` | Bearer | Stringing history (owner, assigned coach, consented guardian) |
| PATCH/DELETE | `/api/string-setups/:id` | Bearer | Update / retire / delete a stringing (same authz) |
| POST   | `/api/admin/catalogue/import`| Bearer + `admin` | CSV catalogue import, `text/csv`, 1 MB cap |

Gear endpoints, the CSV column spec and the provenance rules they enforce are
documented in [`../docs/catalogue.md`](../docs/catalogue.md). Two things that
bite if you do not know them: **tension is stored in kilograms only** (clients
derive lbs = kg × 2.2046), and `EquipmentProduct.variant` is `""` rather than
`null` when absent, because Postgres treats NULLs as distinct in a unique index
and the import's upsert would otherwise never collide.

## Library

The coaching knowledge base — drills as reviewed YAML documents under
`content/drills/`, imported into Postgres. Full rules, the diagram coordinate
system and the draft → reviewed → approved → retired lifecycle are in
[`../docs/library.md`](../docs/library.md).

| Command | What it does |
|---|---|
| `npm run content:validate` | Validate every drill document (schema, vocabularies, diagram bounds, cue length, duplicate ids, provenance). Non-zero exit on any problem. Run in CI. |
| `npm run content:import` | Upsert `approved` drills into Postgres by slug. Idempotent — unchanged content writes nothing. |
| `npm run content:import -- --include-reviewed` | …and `reviewed` drills too. This is what the seed runs, so a demo database is never an empty library. |
| `npm run content:schema` | Regenerate `content/schema/drill.schema.json` from the zod schema. A spec fails if the committed file drifts. |

Models: `Drill`, `DrillSource`, `DrillTag`, `DrillReview`, `SessionTemplate`,
`GeneratedSession`, `CoachPreference`. `retired` hides a drill; nothing is ever
deleted, because a finished training plan may point at it.

`POST /api/training-plans` accepts an optional `libraryDrillId` on each drill.
It must resolve to an **approved** drill the caller can see (`global`, their own,
or their academy's) — anything else is a `400`. The saved plan drill returns it,
and the link is `SetNull`: retiring a library drill never erases a plan a player
already worked through.

## Demo logins (seeded)
`player@test.com`, `coach@test.com`, `observer@test.com`, `admin@test.com` —
password `password123` for all. IDs are pinned (`p1`, `c1`, …) to match the
front-end mock data. The seed also creates two demo trainings for coach `c1`.

> **Never run the seed in production** — it plants known-credential accounts.

## Deploy
See [`../DEPLOY.md`](../DEPLOY.md) for the full Vercel + Render + Postgres runbook.
`render.yaml` provisions the API service and a managed Postgres.

## Migration status
- ✅ **Auth** — real: signup, login, session, welcome email.
- ✅ **Trainings** — real: CRUD + AI analysis, auth-scoped to owner/participants.
- ✅ **Tournaments** — real: global catalog + per-user entries (`/api/tournaments`,
  `/api/player-tournaments`), auth-scoped to the current player.
- ✅ **Teams** — real: coach-owned teams + members (`/api/teams`), owner-scoped.
- ✅ **Connections** — real: directed requests with server-side duplicate/recipient
  guards (`/api/connections`) + a users directory (`/api/users/directory`). Users now
  carry a shareable `publicId`.
- ✅ **Training requests + Calendar** — real: `/api/training-requests` (approve creates
  a linked calendar event **and a notification**) and `/api/calendar/events` (recurrence
  expanded into occurrences on read).
- ✅ **Gear catalogue · String setups** — real: `/api/catalogue` (+ `/facets`),
  `/api/players/:id/string-setups`, `/api/string-setups/:id`, and an admin-only
  CSV import at `/api/admin/catalogue/import`. Every product carries `source`,
  `sourceUrl` and `lastVerifiedAt`; `lastVerifiedAt` is null unless the source
  was genuinely retrieved and cross-checked.
- ✅ **Finance · Equipment · Notifications · Profile** — real, self-scoped:
  `/api/players/:id/finance` (+ summary), `/api/players/:id/equipment` + `/api/equipment/:id`,
  `/api/notifications` (+ `/notification-preferences`), `/api/me/profile`.
- ⏳ **aiInsights** — the only holdout. It is a *derived computation* (aggregates
  trainings/equipment), not stored CRUD, so it still runs client-side against the mock.
  To make it production-correct, either port the heuristics to the server or have the
  client compute over the now-real trainings/equipment. Everything else is real.
