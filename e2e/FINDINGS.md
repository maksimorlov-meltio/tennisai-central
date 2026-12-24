# E2E findings, 24 December 2026

Code tested: `8e1f04b` (live today). Run `51606557948`: fresh PostgreSQL 16, all 21 migrations, seed run twice, production web build (`VITE_API_BASE_URL=/api`, served by `vite preview`, not Caddy), API in development mode with `REQUIRE_EMAIL_VERIFICATION=false` and `MINOR_AGE_THRESHOLD=14`. Chromium only; phone = 390x844 mobile emulation, desktop = 1280x800. The live server was not contacted. Screenshot paths are on the `e2e-results` branch.

## Headline

- Migrations and seed work. 598 API requests: **no 5xx, no hang, no malformed body**.
- **No navigation item and no account-menu item was dead** in any role at either size (270 page records: none stuck, none blank).
- Coach to player connection, player file, team, academy, parent link, session check-in, match, string job, expense and training request all complete end to end. On a phone, four of them are blocked by finding 1.

## 1. Broken (ranked)

**1. Phone: quick actions stop working once the player dashboard has ordinary content.**
Player, phone. The dashboard becomes wider than the screen (seen: 413px, 516px, 595px on a 390px screen). The quick-action sheet is then cut off at both sides and mostly below the screen; "Enter a match score", "Log a string job" and "Add an expense" cannot be tapped, and in the wider run the buttons inside the forms could not either.
Evidence: brand-new player, 4 of 4 taps work; player with a few notifications, 1 of 4; same player with one CSS rule letting the cards shrink (`main .grid > * { min-width: 0 }`), 4 of 4 at 390px. `shots/probe-taps-with-activity.jpg`.
Cause: the "Next tournament / Recent notifications" row is `grid gap-6 lg:grid-cols-2` with no one-column track or `min-w-0`, so the one-line (`truncate`) notification text sets the column width. `src/pages/dashboard/PlayerDashboard.tsx:298`. The parent dashboard also overflows (436px), `src/pages/dashboard/ObserverDashboard.tsx:265`.
Not verified on a physical phone or iOS Safari.

**2. The 30th page load or sign-in in 15 minutes, per IP address, signs the person out and refuses sign-in.**
All roles. After 30 reloads the app drops to the login page, which says "Too many requests". Everyone behind one Wi-Fi (an academy, a family) shares the allowance.
Evidence: `limits.json` `reload.loggedOutAfter: 30`; `shots/limit-reload-logged-out.jpg`, `shots/limit-login-refused.jpg`. Ordinary clicking around did not hit the general limit (120 page views, 65 API calls).
Cause: `/api/auth/me`, called on every page load, sits under the 30-request auth limiter (`server/src/index.ts:58`, `:112`), and any failure of it, 429 included, deletes the stored session (`src/auth/AuthContext.tsx:45`).

**3. A player under 14 can register but can never sign in when the server has no mail; the sign-in screen says an email was sent.**
Signup says "This server cannot send email yet". Sign-in (HTTP 423) says "We've emailed them a link". No link exists and there is no approval tool.
Evidence: `shots/flow-mobile-h-minor-046-13-year-old-signs-up.jpg`, `...047-13-year-old-tries-to-sign-in.jpg`.
Cause: `server/src/auth/routes.ts:268` (no token without mail); fixed message `server/src/auth/guardianConsent.ts:225`.
Related: under the code's production defaults (verification on, no mail) **every** signup returns 503 "Registration is temporarily unavailable" (`limits.json` `productionDefaults`). Which setting and mail transport the live server has is unknown to this run.

**4. The player dashboard's Finance card shows wrong money.**
(a) A new player with a EUR 47 stringing expense sees Total EUR 0. (b) Demo player: the card shows Training EUR 800, Travel EUR 640, Total EUR 1,660; those rows are USD, and EUR 573 of real EUR expenses is missing.
Evidence: `shots/nav-new-player-desktop-00-dashboard.jpg` against `shots/nav-new-player-desktop-06-finance.jpg`; `shots/nav-player-mobile-00-dashboard.jpg` against `shots/nav-player-desktop-06-finance.jpg`.
Cause: `server/src/finance/routes.ts:266-298` adds across currencies, returns only four old categories (not coaching, stringing, entry fees) and labels the sum with one currency.

**5. A player with no expenses cannot give a parent access to Finance.**
The parent is told "Ask them to grant you access from their Finance page", but that page shows only an empty state, with no Access tab, until an expense or budget exists.
Evidence: `shots/nav-new-player-mobile-06-finance.jpg`, `shots/probe-parent-finance-after-20s.jpg`. Granting works once there is an entry (`shots/probe-parent-finance-granted.jpg`).
Cause: `src/pages/FinancePage.tsx:774` renders the tabs, Access included, only when there are entries or a budget.

## 2. Works, but confusing or empty (ranked)

1. **Trainings looks empty after a session is logged.** It opens on "Upcoming", so past sessions give "No trainings match / Nothing matches the current filters", for a new coach even while the menu badge says 1 to review. Coach and player, both sizes. `shots/nav-new-coach-desktop-06-trainings.jpg`. `src/pages/TrainingsPage.tsx:659`.
2. **Matches saved from the Matches page count for nothing in win/loss unless Result is picked by hand.** It defaults to "Not recorded" even with a score of 6-3; the phone quick action derives it. Stats, dashboard, coach and parent then show dashes. `shots/nav-new-player-desktop-04-stats.jpg`. `src/components/matches/MatchForm.tsx:185`.
3. **Stats are mostly "Not enough matches yet" for a new player.** Three matches give win/loss, form and surface only. Percentages need 5 matches, trends need 3 such periods, serve figures need counts typed in by hand.
4. **Your own ID is not on Connections.** It is only on Profile, behind the avatar menu, so "give me your ID" has no obvious answer. All roles. `shots/flow-mobile-signup-007-player-find-own-id.jpg`.
5. **Session Builder does not use the coaching library.** "Generate session" makes no API call; it builds text in the browser (`src/pages/SessionBuilderPage.tsx:161`). The server's library-based `/api/sessions/propose` has no screen, and with the 10 seeded drills answers 422 for a 90-minute session ("closest: 15").
6. **Desktop sidebar scrolls away on long pages** (from the full-page capture and the code, not scrolled by hand): the `aside` is one screen high and not sticky while the whole document scrolls. `src/layouts/DashboardLayout.tsx:339-350`.
7. **Parent: Finance is a dead end by default.** The dashboard card says "Select a connected player" with only one child, and the page then says "No access". (Access is deliberately off until the player grants it.)
8. **Admin menu "System Alerts"** opens "System alerts are not built". **Admin "Connections"** says "View all platform relationship records" but lists only the admin's own (`server/src/connections/routes.ts:158`).
9. **Signup success is headed "Check your email"** above "You can log in now", with a "Resend it" link, when no email is involved.
10. **Forgot password** honestly says reset is unavailable and to ask the coach; there is no way for the coach to do it in the app.
11. From reading the code only: a player with two coaches can request training from just the first (`src/pages/TrainingRequestsPage.tsx`, `connectedCoach`).
12. Console only: a 404 for `/api/players/:id/photo` on coach screens when the player has no photo; one uncaught Leaflet `_leaflet_pos` error for a parent on desktop.

## 3. Fine

- Every sidebar and drawer item: player 13, coach 13, parent 7, admin 6, both sizes, seeded accounts; player, coach and parent again with new accounts. Phone drawer closes on selection and nothing is below its fold.
- Account menu: Profile, Notification settings, Spanish, theme, search (Ctrl+K), log out.
- Signup and first sign-in (adult and 17-year-old), first-run dialog "Skip for now".
- Connect by ID (lower case accepted), notification, approve, player on Players, player file.
- Coach quick "Log training", Create Training dialog, team create and add player, academy create, invite, accept, assign (the creator can assign himself).
- Player check-in, match score, string job, expense (subject to finding 1), and all four appear in the coach's player file.
- Session Builder generate, save to plan, player sees the plan. Training request and coach approval. Player adds a tournament.
- Parent links to child; child page shows week, trainings, results; calendar follows.

## Not exercised

- Taking the register and writing a review in the UI (the probe stopped at the hidden past session; the attendance API returned success). Calendar "Add Event" submit in the UI (the harness did not fill the required fields; the API create works). "Add to a training" from Session Builder.
- Anything needing mail (verification, guardian approval, reset link), AI advice (no provider configured), photo upload, push, exports.
- Caddy/HTTPS, a physical phone, Safari or Firefox, and migration of the live database's existing data (only an empty database was migrated).

The 3 remaining "findings" in the API sweep are expected or harness-side: 409 deleting a session with a register (by design), 422 from propose (item 5 above), 400 adding a tournament without level or category (the harness omitted them). The 6 failed flow steps in `summary.md` are finding 1.

## Re-running

Pushing any commit to an `e2e/**` branch on the fork runs `.github/workflows/e2e.yml` (about 35 minutes) and force-pushes `e2e-results`. A commit message containing `[probe]` runs only the API sweep, `e2e/probe.mjs` and the limit checks.

---

# Round 2, 24 December 2026

Tested commit `2ce2cf4` (run `51628616478`, all six jobs green). Its product code is identical to `release/round-2` at `efcb8cf` (the release plus the security commits). Same environment as round 1: fresh PostgreSQL 16, no mail, no AI key, Chromium only, phone 390x844 and desktop 1280x800. The live server was not contacted.

## Before deploying

Deploy `release/round-2` at `efcb8cf` or later with no further product change. `14ce7d5`, the earlier tip, does not have the security commits.

## Headline

- No 5xx, hang or malformed body in 712 API requests (the AI write-up answers 503 "not switched on", as intended).
- No dead menu destination; no allowed page refused and no forbidden page shown in 272 direct visits.
- Four of the five "broken" items are fixed outright; the fifth (under-14 signup) now refuses honestly, so under-14s cannot join until the server has mail.
- Frontend 1286 of 1286 tests, backend 1870 of 1870, both type checks clean. No database schema change since the code tested in round 1.

## Verdicts

| Round 1 item | Verdict | Evidence |
|---|---|---|
| B1 phone quick actions blocked | Fixed | Dashboards 390px wide for four account types; 4 of 4 taps brand-new and with activity. Control: forcing the old overflow back gives 517px and blocks the tap. |
| B2 30th load signs out | Fixed | 40 reloads stay signed in. Session check answering 429, 500 or offline keeps the session and recovers; 401 signs out. Still 429: 31st wrong password, 31st signup, 11th forgot-password, 31st reset-password. |
| B3 under-14 locked out, false "emailed" | Fixed (join still impossible without mail) | Refused on the form and by the API (503), no database row; locked accounts are told no mail was sent, or the link expired. |
| B4 wrong money on dashboard | Fixed | EUR 47 shows EUR 47; mixed account shows EUR 573 and names USD 1,660 separately; parent card the same; last-year-only says none for this season. |
| B5 no Access tab without expenses | Fixed | Tab present, Grant creates the grant, parent opens the ledger, both sizes. |
| 1 Trainings looks empty | Fixed | Opens on the tab holding the session, coach and player. |
| 2 match result "Not recorded" | Fixed | 6-3 6-4 stored as a win without choosing. |
| 3 stats mostly empty | Fixed | 1, 3 and 8 matches match hand counts (sets, games, tie-breaks, deciding sets). Percentages still need 5 matches and say so. |
| 4 own ID not on Connections | Fixed | Shown; Copy puts it on the clipboard. |
| 5 Session Builder ignores library | **Not fixed** | Generate makes no API call; `/api/sessions/propose` still 422 for 90 minutes. |
| 6 sidebar scrolls away | Fixed | Stays at top on all 26 desktop pages that scrolled. |
| 7 parent Finance dead end | Fixed | Page and card say exactly what to ask the child to press. |
| 8 admin Alerts / Connections | Half fixed | Connections now says it lists your own. "System Alerts" is still a menu item for a page that is not built. |
| 9 "Check your email" after signup | Fixed | "Account created. You can sign in now." |
| 10 forgot password | Changed | Says so at once and who can help. Still no reset a coach can do in the app. |
| 11 two coaches, first only | Fixed | Request reaches the second coach. |
| 12 console errors | **Not fixed** | Missing-photo 404 on coach screens (24 page records); Leaflet `_leaflet_pos` uncaught error (this run: admin, desktop). |

## Also verified

- Security fixes: doubled-slash sign-in paths return 404 and give no extra guesses; IPv6 counted per /64; profile changes limited per address (61st refused); shared tablet at both sizes shows the next user nothing of the coach's, drafts and token cleared even when the server never answers sign-out; email change and signup still work without mail; AI status reports off.
- "What to work on" and the coach briefing agree with the data in the real database; parent, unlinked coach and wrong role get 403, signed-out 401. No write-up button while AI is off.
- Aces and double-fault steppers store what was tapped. Taking the register, adding a calendar event and adding a tournament now work in the UI.
- Landing, sign-in and signup at 390, 320, 844x390 and 1280: ball animates, page stays responsive, every control clickable, still under reduced motion, no console errors.

## New defects (ranked)

No new blocker found in the product.

1. **At the general limit the screen does not say why.** 300 API calls per person per 15 minutes; a full page load costs 7 to 11, so roughly 30 to 40 full reloads reach it. In-app browsing did not (120 page views, 67 calls). The person stays signed in but sees "Something went wrong. Couldn't load the dashboard", and here the coaching questionnaire opened over it. `shots/limit-general-exhausted.jpg`.
2. **Spanish landing page at 320px overflows by 5px**; "Iniciar sesión" is clipped. `shots/public-es-small-landing.jpg`.
3. **Parent without finance access gets a 403 in the console on every dashboard load.** The screen is correct.
4. **Admin has no way to My Profile** from any menu (the same before this release).

## Deployment prerequisite (not a regression)

With the code's production defaults (email verification required) and no mail, **every** signup returns 503, and there is no password reset. `deploy/hetzner/docker-compose.yml` defaults verification to true. Which settings the live server has was not checked.

## Coverage

331 navigation records (157 menu destinations, 76 sibling strips, 28 in-page links, 70 account, search, theme and sign-out steps), 272 direct route visits plus Spanish and 320px passes, 88 journey steps (0 failed), 183 scenario checks (1 failed: item 2 above), 24 targeted probes, 712 API requests, 900+ screenshots.

Menu reachability: every page is reachable from a menu or a link on a page, except admin My Profile. The rest without a menu entry are redirects or detail pages opened from lists.

## Not exercised

Anything needing mail (verification link and its binding to an address, guardian approval, reset link), AI switched on, photo upload, push, exports, Caddy/HTTPS (including client addresses behind the real proxy), a physical phone, Safari, Firefox, and an upgrade over the live database's existing data.
