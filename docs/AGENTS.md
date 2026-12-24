# tennisai-central — Agent team

Project-scoped Claude Code subagents live in [`.claude/agents/`](../.claude/agents). Each owns one part of the stack. Invoke one by asking for its area of work, or by name.

| Agent | Model | Owns | Invoke for |
|---|---|---|---|
| **manager** | Opus | Delivery lead / coordinator | "plan this", "break this down", "who does X", roadmap, multi-role features |
| **backend** | Sonnet | Express + Prisma + PostgreSQL API, auth, authz, validation | endpoints, auth, mock→real migration, anything server-side |
| **frontend** | Sonnet | React 18 + Vite + TS + shadcn/ui pages, hooks, forms | pages/components, routing, data hooks, responsive/theming |
| **designer** | Sonnet | Design tokens (`src/index.css`), calendar palette, court picker, a11y | "restyle this", "does it look right", spacing/colour, accessibility, dark mode |
| **fullstack** | Sonnet | End-to-end vertical slices across client + server | a feature that touches both halves at once |
| **db** | Opus* | Prisma schema, migrations, seed, indexes, query perf | schema changes, new models, migration review, data modeling |
| **devops** | Sonnet | Build/run (FE :5180 / API :4000), env & secrets, migrations-on-deploy, CI | "how do I run/build/deploy", env/proxy/port issues, CI |
| **security** | Opus | Adversarial review **and** fixes: authz/IDOR, auth, secrets, XSS | before merging auth/API changes, hardening pass, "is this safe" |
| **test** | Sonnet | Vitest suite, browser E2E, type-checks — the PR gate | "run the tests", "verify this", "add a test for", "did I break anything" |
| **marketing** | Sonnet | Positioning, launch plan, landing/feature copy, competitor scans | "how do we describe this", landing copy, launch plan, naming |
| **lawyer** | Opus | GDPR (esp. minors), privacy policy, ToS, consent, DPA — advisory | "privacy policy", "is this GDPR-ok", kids' data / parental consent |
| **researcher** | Sonnet | Coaching-library content: drill documents in `content/drills/**`, taxonomy, provenance | "add drills for X", "research this pattern", filling a library gap |
| **reviewer** | Opus | Adversarial review of library content: provenance, overlap/copyright, duplicates, safeguarding | before a drill batch goes to a human for approval; periodic library audit |
| **tennis-coach** | Opus | The coach's voice: turns the coach's own answers (`docs/coach/`) into requirements; the coach's one-screen file on each player | "what does the coach need", coach overview, before any player-facing feature is specified |
| **player** | Sonnet | The player's voice (13–17, on a phone): onboarding, 30-second entry flows, the player dashboard and what a player gets back | "too much to fill in", quick entry, onboarding, "why would a player open this" |
| **string** | Opus | Stringing: the strings engine, venue-conditions adjustment, string log and restring reminders, the string and racket catalogue | "what tension", "string for clay / altitude / cold", restring reminders, catalogue |
| **ai-insights** | Opus | "What to work on" for the player, the coach's briefing, and the optional LLM layer (evidence only, coach-first, off without a key) | "what should they work on", focus rules, coach briefing, AI advice, prompts, AI cost |

\* `db` runs on Opus for schema/architecture reasoning.

Other specialists in `.claude/agents/` not listed above: **api-test**, **auth-recovery**, **match-stats**, **notify**.

## How the coach, player and string agents work together
1. The coach answers `docs/coach/interview.md`; his answers are saved as `docs/coach/answers.md`.
2. **tennis-coach** turns them into `docs/coach/brief.md`: what the coach reads, when, and the minimum a player must enter for it.
3. **player** builds the entry flows from that brief. A field that traces to no line in the brief is not asked for.
4. **string** owns everything about strings and conditions that either of them shows.
5. **db**, **security** and **designer** are called in by all three for schema, access rules and look.

## Stack the team operates on
- **Frontend:** React 18 · Vite · TypeScript · shadcn/ui + Tailwind · TanStack React Query · React Router. Dev server on **:5180**. Design tokens in `src/index.css` — warm paper/ink base, **matte forest-green accent**, sharp corners, matte (no glow); `destructive` = red (delete only).
- **Backend:** Node (ESM) · Express · TypeScript (tsx) · Prisma · **PostgreSQL** · JWT (HS256) + bcrypt (cost 12) · role-based authz (`server/src/authz.ts`). API on **:4000**, proxied at `/api`.
- **Roles:** player · coach · observer (parent) · admin (academy).

## House rules every agent follows
- Don't rewrite from scratch; reuse existing components; no unnecessary dependencies.
- Never expose secrets in client code; never commit `.env`.
- Schema changes go through Prisma migrations.
- Real logic only — no fake buttons, no hard-coded analytical conclusions, no fake "AI".
- Every data view has loading / empty / error states; strict TypeScript; responsive + light/dark.
- Nothing is "complete" without test evidence.

## Honesty & scope guardrails
- Never claim the app is "fully secure", "penetration-tested", "security-approved", or "GDPR/legally approved" — state what was actually checked.
- Synthetic data only — no real data belonging to children.
- No public deploy, domain purchase, or DNS change without explicit approval.
