# Security

This file says how to report a problem, what has actually been checked in this
codebase, and — just as important — what has not. It does not claim the
application is secure. It records the work done so far so that the next person
can see where to look.

## Reporting a vulnerability

Please do not open a public issue for anything that could be a security
problem.

1. Use GitHub's private vulnerability reporting on this repository
   (**Security → Report a vulnerability**). It creates a private advisory that
   only the maintainers can see.
2. If that is not available to you, contact the repository owner directly
   through their GitHub profile and ask for a private channel before sending
   details.

Include what you found, how to reproduce it, and what you think the impact is.
You will get an acknowledgement, and a fix or a reasoned answer, as fast as a
one-maintainer project allows — the target is a reply within a week. Please
give us a chance to fix it before you publish. There is no bug bounty.

Do not test against the hosted instance with real accounts, and never with
data that could belong to a child. A local checkout with the seeded synthetic
accounts (`CONTRIBUTING.md`) reproduces everything the hosted version does.

## Supported versions

Only `main` and whatever is currently deployed from it. There are no release
branches; fixes land on `main` and are deployed from there.

## What has been checked

Each item names the thing, where it lives, and how it was verified. "Verified"
means tests, a code reading, or an executed drill — not a third-party audit.

### Authentication

- **Password storage** — bcrypt, cost 12 (`server/src/auth/`). Hashes never
  leave the server: `server/src/lib/publicUser.ts` strips `passwordHash` and
  the guardian-consent token from every user object that is serialised, and a
  test beside it fails when a new `User` field appears that nobody has
  classified as public or private.
- **Sessions** — JWT (HS256) carrying only the user id, verified on every
  request by `requireAuth` in `server/src/http.ts`; missing or invalid token →
  401. Expiry is `JWT_EXPIRES_IN` (one day in the self-hosted deploy).
- **Secret strength** — `server/src/env.ts` refuses to start in production
  when `JWT_SECRET` is missing, shorter than 32 characters, or equal to a known
  development default.
- **Login** — one uniform error for wrong email or wrong password; separate
  statuses (403, 423) only for accounts that already authenticated correctly
  but are unverified or waiting on a guardian's approval. Email addresses are
  normalised before lookup.
- **Sign-up** — self-registration is limited to `player`, `coach` and
  `observer` (`PUBLIC_SIGNUP_ROLES` in `server/src/authz.ts`); `admin` cannot
  be chosen. An optional `MAX_SIGNUPS` cap and mandatory email verification
  (`REQUIRE_EMAIL_VERIFICATION`, on in production) gate new accounts. Accounts
  flagged as minors cannot sign in until a guardian approves.

### Authorization

- Roles come from the database, never from the client. `server/src/authz.ts`
  holds the ladder: `requireRole`, `assertAssignedPlayer` (coach ↔ player),
  `assertGuardianOf` (parent ↔ child), `assertCanActOnPlayer` (the one an
  endpoint calls when an actor targets a player — 11 call sites across the
  route files on 2026-09-05),
  `assertSameAcademy`, `readablePlayerIds`. `server/src/authz.test.ts` covers
  the ladder; route tests under `server/src/**` exercise the deny paths
  (a coach reading a player they are not assigned to, a parent another
  child, and so on).
- Frontend role gating (`src/auth/RouteGuard.tsx`) is user experience only;
  the server is the boundary.
- **Profile photos** — `GET /api/players/:id/photo` (`server/src/photos/`) is
  the only way to read an uploaded photo. The files sit in `UPLOADS_DIR` under
  32 random hex characters and no web server has a route to that directory
  (`deploy/hetzner/Caddyfile` carries a comment saying why one must never be
  added). Authorization runs **before** the endpoint looks at whether a photo
  exists, and the 403 and the 404 carry byte-identical bodies, so a response
  cannot be used to discover whether a given person has a picture; an unknown
  user id is refused the same way rather than 404, so it is not an
  account-enumeration oracle either. For an account below the age of digital
  consent (`isMinorAccount`, which fails closed when the age is unknown) only
  the player, an actively assigned or connected coach, or a guardian with
  `parentalConsent` recorded may read it — not another player, not an observer
  holding a connection, not an unconsented guardian. The check is composed from
  the existing helpers (`assertCanViewPlayerPhoto`) rather than added as a
  fourth ladder. Verified by `server/src/photos/photo.routes.test.ts` (each
  rung and each refusal) and `server/src/auth/minorAccount.test.ts`. Uploads
  are self-only: no route exists for one account to put a photo on another's
  profile.

### Input handling

- Every endpoint validates its body and parameters with zod and rejects
  early; the terminal error handler (`server/src/http.ts`) returns a generic
  500 in production and never echoes internal error text.
- Prisma parameterises all queries. The one raw statement is the health
  probe's `SELECT 1` with no inputs.
- JSON bodies are capped at 1 MB (`express.json({ limit: "1mb" })`).
- **Uploaded images** (`POST /api/me/photo`) — the accepted formats are decided
  by magic bytes, not by the declared `Content-Type` or the file extension. The
  5 MB cap is enforced twice: from `Content-Length` before parsing, and by
  multer's streaming byte count, so a full body is never buffered. Every upload
  is re-encoded with `sharp` into a 512-pixel square WebP and only those bytes
  are written — that re-encode is what removes EXIF and GPS, and the original
  bytes are never persisted. `server/src/photos/storage.test.ts` uploads a JPEG
  carrying a real GPS IFD, proves the fixture carries it, then asserts the
  stored bytes contain no EXIF block at all. Stripping metadata in the browser
  was considered and rejected: anyone can `POST` the original straight to the
  endpoint. The route is rate-limited to 20 changes per 15 minutes per address.

### Rate limits

- Sign-in: 30 failed attempts; sign-up: 30; reset and resend requests: 10; one-time links: 30; all per 15
  minutes per address (an IPv6 address counts as its /64). Profile changes: 20 per person and 60 per
  address. Session restore: 600 per signed-in person. The table is in `server/src/rateLimits.ts`.
- Nothing counts failures per account: many addresses guessing at one account are not slowed down.
- `/api/me/photo`: 20 requests per 15 minutes per address — each upload costs a
  decode, a re-encode and two disk operations.
- All other `/api/*`: 300 requests per 15 minutes per signed-in person, or per address if signed out.
- `/api/health`: outside the general limiter so uptime monitors are never
  throttled into a false alarm, with its own ceiling of 120 requests per
  minute per address (`server/src/health.ts`, tested).

### Transport and headers

- The API runs behind `helmet()` defaults; CORS is locked to `APP_URL`.
- In the self-hosted deploy (`deploy/hetzner/`) Caddy terminates TLS with
  Let's Encrypt, adds `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY` and `Referrer-Policy: strict-origin-when-cross-origin`,
  and is the only container with published ports. The API and PostgreSQL have
  none — they are reachable only on the compose network. HSTS is **not** sent; the
  Caddyfile says why (this file claimed otherwise until 2026-12-24).
- The public health endpoint (`/api/health`, shown on `/status`) returns
  operational facts only — process up, database reachable and its latency,
  API version, uptime, whether sign-up is currently possible and which kind
  of mail transport is configured, calendar-import timestamps and a
  succeeded/failed flag per source. No secrets, hostnames, environment values,
  user counts or error text. The exact key set is pinned by
  `server/src/test/health.routes.test.ts`, so adding a field is a deliberate,
  reviewed act.

### Secrets

- `server/.env` is git-ignored; `server/.env.example` contains no real values.
  Production secrets live in the deploy host's `.env` (never in the repo) and,
  for the calendar-feed workflow, in GitHub Actions secrets.
- The tree was grepped for committed credentials while writing this file;
  none found. The seeded demo passwords are published on purpose and the
  deploy runbook (`DEPLOY.md`) says to delete those accounts if they ever
  reach production.

### Build and delivery

- CI (`.github/workflows/ci.yml`) runs on every pull request and on `main`:
  lint (zero warnings), type-check, tests and build for the frontend; lint,
  Prisma schema validation, type-check and tests for the API. A red check
  blocks merge by convention (branch protection is a repository setting, not
  something this file can promise).

### Backups

- A nightly `pg_dump` (`deploy/hetzner/backup.sh`, 14 kept) is the only copy
  of the database. On 2026-09-05 a restore of the previous night's dump into a
  throwaway PostgreSQL container on the production host was executed and
  verified against the live database — 34 tables, 8 migrations, identical row
  counts on every table users write to. The procedure, timings and gaps are in
  `deploy/hetzner/RESTORE.md`. The dump is unencrypted on the host's disk and
  there is no off-site copy; both are listed there as open items.
- Since profile photos arrived, the same script also writes a nightly
  `uploads_*.tar.gz` of `UPLOADS_DIR` (14 kept), because those files are not in
  the `pg_dump` and a database-only restore would leave every photo row
  pointing at a file that is not there. The photos are on a persistent compose
  volume (`uploads`), added in the same change. **The photo restore has not
  been drilled** — the procedure in `RESTORE.md` is the exact inverse of what
  the backup writes, but it has not been executed, and it is listed there as an
  open item.

## What has NOT been checked

- **No external penetration test** or independent security review of any
  kind. Everything above was done by the people who wrote the code.
- **There is no account-deletion or erasure path at all.** Searched on
  2026-09-07 while adding profile photos: no `DELETE` route touches a user, no
  `prisma.user.delete` call exists anywhere in `server/`, and nothing in the
  client offers it. So a person cannot delete their account, and the photo
  feature has nothing to hook a "delete the file too" step onto. Replacing a
  photo deletes the file it replaces and removing one deletes it, but an
  erasure request would today have to be carried out by hand — including the
  file under `UPLOADS_DIR`, which nothing else would clean up. This is the
  first data the product holds that an erasure would have to reach outside the
  database, and it needs building.
- **No formal GDPR / data-protection assessment.** The product stores names,
  e-mail addresses, and training data about people who may be minors. A
  privacy policy and a guardian-consent step exist; no DPIA, no records of
  processing, no legal review. Do not describe the app as GDPR-compliant.
- **No dependency audit beyond `npm audit`.** Output on 2026-09-05, production
  dependencies only (`npm audit --omit=dev`):

  Frontend:

  ```
  react-router  6.0.0 - 7.17.0
  Severity: moderate
  React Router: Open redirect via backslash in <Link> and useNavigate (CVE-2025-68470 bypass) - https://github.com/advisories/GHSA-wrjc-x8rr-h8h6
  React Router: Arbitrary Constructor Injection via deserializeErrors() in React Router SSR Hydration - https://github.com/advisories/GHSA-337j-9hxr-rhxg
  fix available via `npm audit fix`
  node_modules/react-router
    react-router-dom  6.0.0-alpha.0 - 7.17.0
    Depends on vulnerable versions of react-router
    node_modules/react-router-dom

  2 moderate severity vulnerabilities
  ```

  Backend:

  ```
  qs  2.2.5 - 6.15.3
  Severity: moderate
  qs array-limit bypass via bracket-key comma parsing - https://github.com/advisories/GHSA-x5fp-wj9c-mxmx
  qs: Denial of Service via Attacker Controlled isBuffer - https://github.com/advisories/GHSA-4mjr-xmp4-gh2g
  fix available via `npm audit fix`
  node_modules/qs
    body-parser  1.20.5 - 1.20.6
    Depends on vulnerable versions of qs
    express  4.22.2
    Depends on vulnerable versions of body-parser
    Depends on vulnerable versions of qs

  3 moderate severity vulnerabilities
  ```

  Including dev dependencies the counts are 11 (frontend: 1 low, 5 moderate,
  5 high) and 5, one of them high (backend). Dev-only packages never reach a
  user's browser or the running API, but they do run on developer machines
  and in CI. Assessment of the two production advisories: the app does
  not use server-side rendering (the `deserializeErrors` path is not
  reachable), and the only `navigate()` / `<Navigate>` targets in `src/` are
  fixed strings — no user-supplied redirect parameter exists to abuse. The
  `qs` advisories concern query-string parsing of hostile input; Express
  parses query strings for every request, so the upgrade should be taken at
  the next dependency pass. Neither has been patched yet by this work.
- **No fuzzing, no load testing, no review of the mobile/PWA push-notification
  path** (`web-push`) beyond its tests.
- **No Content-Security-Policy on the web app.** Helmet sets one on API
  responses, but the SPA is served by Caddy without a CSP header. The session
  token is kept in `localStorage`, which means a cross-site-scripting bug
  anywhere in the SPA would expose it; the mitigation today is React's
  default escaping and the absence of user-controlled HTML (the single
  `dangerouslySetInnerHTML` in `src/components/ui/chart.tsx` renders CSS
  generated from a static config, not from user input). A CSP and a move to
  an `HttpOnly` cookie are both open items.
- **Branch protection and secret scanning** are GitHub settings that were not
  verified from the repository.
- **The live restore path** (stop API → wipe schema → restore → start API)
  has been rehearsed in a throwaway container, not executed against the
  production database.

## Access reviews of 2026-12-23

Two reviews of the same day's work, before any of it was deployed: the first of
wave 1 (academies, parent access, the coach's player file, quick entry, strings),
the second of what was merged after it (coach load, team overview and adding
several members, match trends, session check-in). Both were code readings with
route tests against a mocked database, done by a reviewing agent working for the
people who wrote the code. Neither was external, and nothing was run against a
real PostgreSQL, a browser or the live server. The tests are in
`server/src/test/accessReview.routes.test.ts`.

**Holes fixed, first review**

- A parent's read-only guard could be walked past with an extra space in the
  `Authorization` header.
- A finance grant kept working after the link it was given over had ended.
- An active connection counted as authority over anybody, including a colleague,
  a parent or another player. It now counts over a player only.
- The server did not enforce which roles may connect; only the client did.
- A stranger could take on the consenting guardian's role by typing that email
  address into their own profile. It now has to be verified.
- What a string job cost, spending averages, and the free text of team events
  reached parents who had no grant for it.
- An academy admin demoted to coach kept an admin's reads.

**Holes fixed, second review**

- After a link ended, a coach could still write to the player: save a session
  proposed earlier onto their training plan, reword an old calendar event or
  answer an old training request (each of which sends the player the coach's
  words as a notification), change or delete matches they had recorded,
  and reword their own match notes.
  All of these now need a live link. Reading a match one recorded does not.
- Two connected coaches could read each other's match notes and save training
  plans onto each other.
- Editing, cancelling or deleting a training notified players whose link had
  ended, with the session's new title. They are no longer told, and an edit takes
  them off a session still to come; a session that is over, or where they were
  marked or checked in, keeps their place.
- A coach's private notes on a session or a calendar event, and the whole
  attendance register with its notes, were in the response sent to every
  participant, though the page did not show them. Notes now go only to whoever
  owns the session or event, and a participant gets their own mark alone
  (`server/src/trainings/privacy.routes.test.ts`).

No route added after the first review was found to skip the shared helpers.

**Mitigations added**

- An adult whose request a player declines, or whose link a player ends, cannot
  ask that player again for 90 days; a second decline is final. A request from
  the player clears it. The adult gets the same answers as for an id that does
  not exist (`server/src/connections/refusals.ts`).
- When an adult becomes linked to a player under 18, the coaches that player
  already has are told who (`server/src/connections/newAdultNotice.ts`).
- Before deciding, the player is told what that adult will be able to see.

**What these do not do.** A refusal is tied to an account, and sign-up is open:
a refused adult can make another account and ask again. An adult who saw the
player's id work before can infer that they were refused. Nobody is told when a
player with no coach yet links their first adult. For a player of 14 or over,
nothing verifies that a "parent" is one.

**Known and not fixed**

- When a coach edits a session that is already over, a former player who took part
  still sees the new text in their own history. They are not notified. Their place
  on it is kept because it is a record.
- Coach load counts sessions from the 28 days before a member joined, and in an
  academy with one player the per-coach counts are that player's.

**Open decisions for the owner**

1. **Should sign-up become invitation-only before families outside the first
   group are let in?** This is the main one. Everything above slows down a
   stranger with an account; an invitation is what stops them having one.
2. Should a parent's link to a player of 14 or over need a second confirmation,
   from the coach or from a guardian's verified email?
3. May an academy assign a player a coach whom that player has declined or
   removed? Today it may; the player is notified and can leave the academy.

## Review of 2026-12-24 (round 2, before deployment)

What was reviewed: the server, `src/auth` and `src/lib` changes in `release/round-2` —
rate limits, session restore, under-age sign-up without mail, match facts, the
focus and briefing routes, the optional AI write-up, the finance summary. Same
method and same limits as the reviews above: a code reading with route tests
against a mocked database, by a reviewing agent that did not write the code. No
real PostgreSQL, browser, mail server, AI provider or live server was involved.

**Holes fixed**

- `POST /api/auth//login` (doubled slash) reached the sign-in handler and no
  sign-in limiter; reset, resend and the other one-time routes likewise. New in
  this release. The photo limit could be passed the same way before it. A doubled
  slash is now a 404 (`server/src/rateLimits.ts`).
- An email-verification link proved an account, not an address: a link received
  at one's own address still verified the account after its address had been
  changed to somebody else's. A verified address is what makes a parent account a
  young child's guardian, so this undid part of the 2026-12-23 fix. Older than
  this release. The link now names its address; links sent before the deploy stop
  working and have to be requested again.
- Limits by address counted single IPv6 addresses, and the new per-person limit on
  profile changes, which send mail, multiplied with the number of accounts.
- Signing out left everything already fetched in memory, photos included, and form
  drafts on the device. Several cache keys name no user, so the next person to sign
  in on the same tab could be shown the last one's sessions. Sign-out also waited
  for the server. Both older than this release (`src/auth/AuthContext.tsx`).
- Parallel requests for AI advice or match preparation all passed the same monthly
  cap. The AI features now share one running generation per person.
- An AI provider's error body, which can echo the key or the prompt, was stored
  with the attempt. Only the status and the error type are kept.

**What the AI features send, if a key is ever set**

They are off without `AI_PROVIDER` and `AI_API_KEY`. Text goes to
`api.anthropic.com/v1/messages` or `api.openai.com/v1/chat/completions`.

- *Coach briefing*: rule codes, counts and words from fixed lists. No free text.
- *Training advice* and *match preparation*: for up to 15 past sessions the
  requesting coach ran, the session's date, type, intensity, length and rating; the
  coach's own **title, goal, "worked on" and "next steps"**; and each advised
  player's check-in: feeling, energy, tags and their **note**. Match preparation
  adds the tournament's **name, city, country and start date**. Those texts are
  typed by hand and can say anything, including about health or other children. The
  advised players' exact names in them are replaced since this review; nicknames,
  misspellings and other people's names are not.

**Known and not fixed**

- No per-account limit on failed sign-ins (none existed before either). A lockout
  would let a stranger lock a child out, so it needs a design, not a number.
- An AI answer that cannot be read is paid for but not counted towards the monthly
  cap in training advice and match preparation. The caps are per account, and
  accounts are free to create; set a spending limit at the provider.
- Changing one's email address does not ask for the password, and a password reset
  does not end sessions already open (they last up to `JWT_EXPIRES_IN`).
- With `REQUIRE_EMAIL_VERIFICATION=false`, sign-up marks every address verified
  without proof, including the one a guardian is recognised by.
- Sign-up says when an address is already registered, and sign-in answers an
  unknown address faster than a wrong password.

**Open decision for the owner:** may the free text listed above be sent to an AI
provider at all, given that it is about minors? Until that is decided, no key
should be set.

## Keeping this file honest

When you check something, add it under "checked" with where and how. When you
learn something is unverified, add it under "not checked". Never remove an
item from the second list without doing the work.
