# Coach's brief — PROVISIONAL

> **Status: provisional, 2026-12-23.** The owner asked for the build to proceed without
> waiting for the coach interview (`docs/coach/interview.md`). Nothing below is the coach's
> own words. Every line is a proposal from the build team, written so the work has a
> contract to build against. When the coach's answers arrive (`docs/coach/answers.md`),
> the **tennis-coach** agent rewrites this file and anything built from a line that
> changes is revisited.

## Who uses TennisAI (owner's decision, 2026-12-23)

| Role | Who | What they are there for |
|---|---|---|
| **Player** | competitive juniors, 13–17, on a phone | log what happened in seconds; see their own progress |
| **Coach** | the head coach, then other coaches | read each player's whole file; plan and run sessions |
| **Parent** | a parent or guardian of a player | see their child's week, progress and costs; nothing about other children |
| **Academy** | an academy admin | manage who belongs to the academy and which coach has which player |

Payments are out of scope.

## What the coach reads, and the minimum a player enters for it

"Minimum" is the contract with the **player** agent: a quick entry asks for these fields
and no others before it saves. Anything else is optional, offered after the save.

| # | The coach wants to know | When | Decision it feeds | Minimum the player enters |
|---|---|---|---|---|
| 1 | Did they train, how hard, how did it feel | before the next session | load and content of the next session | the session (pre-selected from the calendar), effort 1–5, one feeling chip |
| 2 | Match result and what went wrong | after every match | what to work on this week | opponent name, win/loss, score, up to three issue tags |
| 3 | What is in the racket and how old it is | before tournaments; when a player complains about feel | restring now or not; change string or tension | racket (pre-selected), string (pre-filled from last job), tension, date |
| 4 | Which rackets and shoes are in the bag and their state | monthly | what needs replacing before the next block | item name and category; condition only when it changes |
| 5 | Where they are going, when, and how | when planning the next block | who can train when; who travels together | tournament (from the calendar) or destination, dates, transport type |
| 6 | What the season is costing | monthly, and when choosing tournaments | which events are worth the trip | amount, category chip, date (today by default); link to a tournament when one is obvious |
| 7 | Who has not logged anything, and since when | weekly | who to chase | nothing — derived |

## What the coach may see (owner's decision, 2026-12-23: "players enter, coach sees it all")

- A coach **connected** to a player reads that player's trainings, matches and stats,
  equipment, string history, trips and **expense** entries, read-only, for as long as the
  connection is active.
- **Income entries** (prize money, sponsorship, grants, family contribution) are not shown
  to the coach. The owner's words were "spending money"; what a family puts in is not
  spending. *Build-team call — the owner can overturn it.*
- The player's own screens say, where the data is entered, that the coach can see it.

## What a parent may see

- Only their own child, and only after the link between them is active (and, where the
  child's age requires it, consented).
- The child's schedule, trainings, matches and results, tournaments and trips.
- Money follows the existing grant rule: the player decides, per parent, what that parent
  may see or add (`server/src/finance/access.ts`). A parent never sees the coach's private
  notes.

## What a player gets back for logging (proposal)

Every save answers "what did that change?" from the player's own data, and from nothing
else: the streak that grew, the stat that moved, hours on the current strings against when
their sets usually die, days to the next tournament, this month's spending against the
budget they set. With too little data to say anything true, it says what the next entry
unlocks. No comparisons between players. No pressure, no guilt.

## Open questions for the coach

1. Which of rows 1–7 does he actually use, and which would he never open?
2. What is missing from this table?
3. What would make his players want to open the app?
4. Which tournaments are missing from the calendar (federation, region, age groups)?
