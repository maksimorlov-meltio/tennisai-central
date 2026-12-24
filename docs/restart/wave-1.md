# Restart — wave 1

Written 2026-12-23 by the coordinating session. The owner's instruction: build the proper
website for **players, coaches, parents and academies**, without further questions.
Payments stay out of scope. The contract for what each role sees is
[`docs/coach/brief.md`](../coach/brief.md) (provisional).

This supersedes the narrower "one coach and his players, no parents, no academies" scope
recorded earlier the same day in the agent briefs.

## Workstreams

Each is one branch, cut from `restart/wave-1`, worked in its own git worktree, and merged
back into `restart/wave-1` by the coordinator. One pull request goes to `main`.

| # | Branch | Agent | Outcome |
|---|---|---|---|
| 1 | `feat/academy-admin` | fullstack | An academy admin can create their academy, add and remove coaches and players, and assign a coach to a player. Replaces the `/admin` placeholder. |
| 2 | `feat/parent-access` | fullstack | A parent linked to a child sees that child's week: trainings, calendar, matches and results, tournaments. Signup offers the parent role again. |
| 3 | `feat/player-quick-entry` | player | Shorter onboarding; quick entry for an expense and a string job next to the existing quick session and quick score; every save says what it changed. |
| 4 | `feat/coach-player-file` | tennis-coach | One page per player for the coach: playing, sessions, equipment, strings, spending. A connected coach reads expense line items, read-only. |
| 5 | `feat/string-venue-reminders` | string | Tension advice for any tournament the player picks, using surface as well as air density; a restring-due notification. |

Not in this wave: trips and flights as their own record (needs a new table), tournament
sources beyond UTR and ITF (the owner has not yet said which are missing), invite-only
signup, payments.

## Rules every workstream follows

1. **Stay in your own worktree and on your own branch.** Commit there. Do not push, do not
   merge, do not touch another worktree.
2. **No new database tables or columns in this wave** unless your row above needs one and
   you say so in your report. There is no PostgreSQL in the build environment, so a
   migration cannot be generated or applied here; one would have to be hand-written and is
   the riskiest thing that could ship. Use the models that exist.
3. **Backend commands need this environment** (there is no real database; tests mock it):
   ```bash
   export NODE_ENV=test DATABASE_URL='postgresql://ci:ci@localhost:5432/ci?schema=public' \
     JWT_SECRET='ci-only-secret-not-used-in-production-000000' APP_URL='http://localhost:5180' \
     PRISMA_SCHEMA_ENGINE_BINARY=/tmp/fake-engine PRISMA_QUERY_ENGINE_LIBRARY=/tmp/fake-engine
   ```
   `npx tsc --noEmit`, `npm run lint`, `npm test` and `./node_modules/.bin/prisma validate`
   all work with it. `prisma migrate` does not. The API cannot be started.
4. **The machine has two CPU cores shared by five workstreams.** While developing, run
   only the test files you touched (`npx vitest run <path>`). Run the full suite of each
   package you changed **once**, at the end.
5. **Both languages.** Every user-visible string goes into `src/locales/en.json` and
   `src/locales/es.json` with identical keys (a test enforces parity and another fails on
   hard-coded text). To keep merges clean, put your new keys together under one new
   top-level namespace named for your workstream where the existing structure allows it.
6. **Authorization is tested, not assumed.** Every new or changed route gets a supertest
   route test proving the wrong user is refused (another coach, another parent, another
   academy) as well as the right one allowed. Use `server/src/authz.ts`.
7. **Minors' data.** Synthetic data only. Never call the live server.
8. **No browser is available to you.** Prove UI behaviour with Testing Library tests. Say
   in your report that it was not seen in a browser.
9. **Honest states.** Loading, empty and error states on every data view; no fabricated
   numbers; no dead buttons.
10. Commit messages: `web:`, `server:`, `docs:` prefixes, as in `CONTRIBUTING.md`.

## What each workstream reports back

- What now works, in one paragraph a non-developer can read.
- Files changed, routes added or changed, tests added (with counts before and after).
- The final output of the gate commands for each package touched.
- Every decision you made that the owner might have made differently.
- What you did not do and what you could not verify.

## Wave 2 (added 2026-12-23, after the owner's follow-up)

The owner added: academy structure with coaches and their players and a view of each
coach's load; adding players to teams; the coach seeing the progress of players and of
groups; better training sessions; better match records and stats. Email login and
password recovery already exist in the code and need only mail credentials on the server.

| # | Branch | Agent | Outcome |
|---|---|---|---|
| 6 | `feat/academy-coach-load` | fullstack | The academy admin sees the structure — each coach with their players — and each coach's load, and can rebalance from there. The admin dashboard stops showing sample data. |
| 7 | `feat/coach-groups-progress` | tennis-coach | Building a team is easy; each team has an overview of its members' activity and results. |
| 8 | `feat/match-records-stats` | match-stats | Richer quick match record (opponent, result, issue tags); stats over time for a player, reusable on the coach's player file. |
| 9 | `feat/session-checkin` | player | After a session the player says how it went in a few taps; the coach sees it. |

The same rules apply. Wave-1 code is already merged into the branch you start from.
