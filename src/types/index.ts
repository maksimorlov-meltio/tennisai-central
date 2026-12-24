// ============================================================
// TennisAI — Core Type Definitions
// ============================================================

// Analytics domain (Stage 1): profile → opponent → match → scouting →
// game plan → post-match → training plan. See ./analytics.ts.
export * from "./analytics";
// Post-match issues (tags + deterministic summaries). See ./matchIssues.ts.
export * from "./matchIssues";
// Roles & tenancy (Stage 2): academies, coach assignments, guardianships.
export * from "./roles";

// --- Enums / Unions ---

export type UserRole = "player" | "coach" | "observer" | "admin";

export type RelationshipStatus = "pending" | "active" | "rejected" | "revoked";

/** @deprecated Use RelationshipStatus — kept for backward compat */
export type ConnectionStatus = RelationshipStatus;

export type TournamentStatus = "planned" | "registered" | "maybe" | "withdrawn" | "played";

export type CalendarEventType = "training" | "tournament" | "match" | "travel" | "recovery";

export type CalendarEventState = "requested" | "tentative" | "confirmed" | "cancelled" | "completed";

export type RecurrenceFrequency = "daily" | "weekly" | "biweekly" | "monthly";
export type RecurrenceEndType = "never" | "count" | "until";

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  endType: RecurrenceEndType;
  count?: number;
  until?: string;
  /** Dates to exclude from the series (for "this event only" edits/deletes) */
  exceptions?: string[];
}

/** Money going out. The first four are the original vocabulary. */
export type FinanceExpenseCategory =
  | "training"
  | "travel"
  | "tournament"
  | "equipment"
  | "coaching"
  | "stringing"
  | "tournament_fee"
  | "accommodation"
  | "food"
  | "membership"
  | "other";

/** Money coming in. Prize money links to the tournament it was won at. */
export type FinanceIncomeCategory = "prize_money" | "sponsorship" | "grant" | "family_contribution";

export type FinanceCategory = FinanceExpenseCategory | FinanceIncomeCategory;

export type FinanceKind = "expense" | "income";

export const FINANCE_EXPENSE_CATEGORIES: FinanceExpenseCategory[] = [
  "training",
  "travel",
  "tournament",
  "equipment",
  "coaching",
  "stringing",
  "tournament_fee",
  "accommodation",
  "food",
  "membership",
  "other",
];

export const FINANCE_INCOME_CATEGORIES: FinanceIncomeCategory[] = ["prize_money", "sponsorship", "grant", "family_contribution"];

/**
 * What the current user may do with a player's finances, as the server says.
 * owner: the player. full / add / view: granted by the player. expenses: a
 * linked coach, who reads expense entries and never income.
 */
export type FinanceAccessLevel = "owner" | "full" | "add" | "view" | "expenses";
export type FinanceGrantLevel = "view" | "add" | "full";

export type EquipmentCategory = "racket" | "string" | "shoes" | "balls" | "accessories";

export type NotificationType =
  | "training_reminder"
  | "tournament_reminder"
  | "request_approval"
  | "finance_update"
  | "ai_insight"
  | "system"
  | "training_request_created"
  | "training_request_approved"
  | "training_request_rejected"
  | "training_request_rescheduled"
  // Emitted by server/src/connections/routes.ts so a connection request is no
  // longer silent. Mapped to the "requestApprovals" preference category.
  | "connection_request_created"
  | "connection_request_approved"
  | "connection_request_rejected"
  | "player_adult_linked"
  // server/src/academies/routes.ts
  | "academy_invitation"
  | "academy_assignment"
  | "training_created"
  | "training_updated"
  | "training_deleted"
  | "calendar_event_created"
  | "calendar_event_updated"
  | "calendar_event_deleted"
  // A coach entering one of their players for a tournament.
  | "tournament_entry_added"
  // A player generated their match preparation for a tournament; their coach
  // is told. Emitted by server/src/ai/routes.ts, gated by "tournamentReminders".
  | "match_prep_ready"
  // A player registered themselves for a tournament; their coaches are told.
  // Emitted by server/src/tournaments/routes.ts, gated by "tournamentReminders".
  | "tournament_entry_registered"
  // The set in a racket reached the hours sets there usually last; the player
  // and their coach are told once. Gated by "systemNotifications".
  | "restring_due";

export type TrainingRequestStatus = "pending" | "approved" | "rejected" | "reschedule_proposed" | "cancelled";

// --- Core Entities ---

export interface User {
  id: string;
  email: string;
  /** Shareable directory ID (e.g. TAI-P-001) others use to connect with you. */
  publicId?: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  emailVerified: boolean;
  /**
   * Storage id of the profile photo, or null when there is none. Present only
   * on your OWN user (GET /api/auth/me, /api/me/profile) — no listing of other
   * people carries it. It is NOT an address: the photo is read from
   * `/api/players/:id/photo`, which authorises by user id, and this field only
   * answers "is there one".
   */
  photoId?: string | null;
  /** When the photo last changed. Used to re-fetch your own avatar after a save. */
  photoUpdatedAt?: string | null;
  /** Stored image type, always image/webp today. */
  photoMime?: string | null;
  /** Set once the user finishes the role-based onboarding questionnaire. */
  onboardingCompletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerProfile extends User {
  role: "player";
  playerPublicId: string;
  dateOfBirth?: string;
  country?: string;
  dominantHand?: "left" | "right";
  playStyle?: string;
}

export interface CoachProfile extends User {
  role: "coach";
  coachPublicId: string;
  organization?: string;
  certifications?: string[];
  country?: string;
}

export interface ObserverProfile extends User {
  role: "observer";
  observerPublicId: string;
  relationToPlayer?: string;
}

export interface AdminProfile extends User {
  role: "admin";
}

export type AnyProfile = PlayerProfile | CoachProfile | ObserverProfile | AdminProfile;

// --- Relationships / Connections ---

export interface ConnectionRequest {
  id: string;
  fromUserId: string;
  fromUserName: string;
  fromUserRole: UserRole;
  /** Shareable id (TAI-P-…, TAI-C-…) as issued by the server. Optional only
   *  because a mock-mode row has no server to supply one — the real API always
   *  sends both, and anything shown to a user must come from here. */
  fromUserPublicId?: string;
  toUserId: string;
  toUserName: string;
  toUserRole: UserRole;
  toUserPublicId?: string;
  status: RelationshipStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectedPlayer {
  id: string;
  playerPublicId: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string;
  connectedSince: string;
}

/** What a player last logged themselves. Mirrors server/src/coach/lastLogged.ts. */
export type LoggedKind = "session_feedback" | "match" | "match_note" | "expense" | "equipment" | "stringing";

/** One player as GET /coach/players lists them. */
export interface CoachPlayer {
  id: string;
  playerPublicId: string;
  firstName: string;
  lastName: string;
  /** Null: the player has logged nothing yet. */
  lastLogged: { at: string; kind: LoggedKind } | null;
}

// --- Teams ---

export interface Team {
  id: string;
  name: string;
  coachId: string;
  players: ConnectedPlayer[];
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceCount {
  /** Present or late. */
  attended: number;
  /** Every mark, excused absences included. */
  marked: number;
}

export interface MatchCount {
  played: number;
  won: number;
  lost: number;
}

/** One 28-day period of a team, counted from its currently linked members. */
export interface TeamPeriod {
  /** Sessions created for this team. */
  sessions: number;
  /** Of those, how many had the register taken. */
  registers: number;
  attendance: AttendanceCount;
  matches: MatchCount;
}

export interface TeamMemberOverview {
  id: string;
  firstName: string;
  lastName: string;
  lastLogged: CoachPlayer["lastLogged"];
  /** Every session the coach ran with this player, team or not. */
  sessions: number;
  attendance: AttendanceCount;
  matches: MatchCount;
  /** Rackets with strings in them, by whether the set is due. */
  strings: { due: number; ok: number; unknown: number };
}

/** GET /api/teams/:id/overview */
export interface TeamOverview {
  team: Team;
  windowDays: number;
  current: TeamPeriod;
  previous: TeamPeriod;
  members: TeamMemberOverview[];
}

// --- Calendar ---

export interface CalendarEvent {
  id: string;
  title: string;
  type: CalendarEventType;
  state?: CalendarEventState;
  startDate: string;
  endDate: string;
  location?: string;
  description?: string;
  playerId?: string;
  playerName?: string;
  teamId?: string;
  tournamentId?: string;
  coachNotes?: string;
  createdBy?: string;
  createdByRole?: UserRole;
  trainingRequestId?: string;
  recurrence?: RecurrenceRule;
  /** ID of the parent recurring event (set on virtual occurrences) */
  recurrenceParentId?: string;
  /** Occurrence index for virtual instances */
  recurrenceIndex?: number;
}

// --- Tournaments ---

/** Sanctioning body / tour. WTF is not a tennis federation — assumed WTA. */
export type TournamentFederation = "ITF" | "WTA" | "ATP" | "UTR" | "USTA";

export interface Tournament {
  id: string;
  name: string;
  city: string;
  country: string;
  surface: string;
  indoorOutdoor: "indoor" | "outdoor";
  altitude?: number;
  ballBrand?: string;
  weatherSummary?: string;
  category?: string;
  level?: string;
  startDate: string;
  endDate: string;
  description?: string;
  /** Sanctioning body — used for the calendar federation filter. */
  federation?: TournamentFederation;
  /** Host-city coordinates, used for the map view + distance-from-me. Null/absent when unknown. */
  latitude?: number | null;
  longitude?: number | null;
  /** When entries close. The only date here you can miss and not get back. */
  entryDeadline?: string;
  ageCategory?: string;
  venue?: string;
  /** The event's own page, for the detail we do not hold. */
  website?: string;
  /** Entries so far — a rough read on field strength. */
  registeredCount?: number;
  /** The rating band the event is aimed at, where it publishes one. */
  utrRangeMin?: number;
  utrRangeMax?: number;
  /** Which feed produced this row, shown as provenance. */
  source?: string;
  /** When that feed last confirmed the event (ISO). Absent for rows entered by hand. */
  lastSeenAt?: string;
  /** When the row itself was last written (ISO) — any edit, e.g. a coach setting the ball. */
  updatedAt?: string;
}

export interface PlayerTournament {
  id: string;
  tournamentId: string;
  tournament: Tournament;
  playerId: string;
  playerName?: string;
  status: TournamentStatus;
  notes?: string;
  /**
   * When the player last ran the match preparation for this event — the
   * server's latest successful match_prep generation. Absent means never.
   * Only the list endpoint fills it in; a freshly written entry has none.
   */
  preparedAt?: string;
}

// --- Finance ---

export interface FinanceEntry {
  id: string;
  playerId: string;
  /** Absent on rows written before the ledger had an income side: an expense. */
  kind?: FinanceKind;
  category: FinanceCategory;
  description: string;
  amount: number;
  currency: string;
  date: string;
  tournamentId?: string;
  /** Who wrote the row — a parent with access, or the player. */
  createdById?: string;
  createdByName?: string;
  updatedById?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type FinanceEntryInput = Pick<FinanceEntry, "kind" | "category" | "description" | "amount" | "currency" | "date" | "tournamentId">;

/** Totals in ONE currency. Never added to another currency's block. */
export interface FinanceCurrencyBlock {
  currency: string;
  entries: number;
  income: number;
  expenses: number;
  net: number;
  byCategory: Record<string, number>;
  incomeByCategory: Record<string, number>;
}

export type FinanceBudgetStatus = "ok" | "warning" | "over" | "unplanned";

export interface FinanceBudgetLine {
  category: string;
  planned: number;
  spent: number;
  remaining: number;
  ratio: number | null;
  status: FinanceBudgetStatus;
}

export interface FinanceBudget {
  id: string;
  playerId: string;
  season: string;
  seasonStart: string;
  seasonEnd: string;
  currency: string;
  lines: Record<string, number>;
  updatedAt?: string;
}

export interface FinanceBudgetInput {
  season?: string;
  seasonStart?: string;
  seasonEnd?: string;
  currency: string;
  lines: Record<string, number>;
}

/** The season plan compared with what was actually spent, as the summary reports it. */
export interface FinanceBudgetSummary extends FinanceBudget {
  progress: FinanceBudgetLine[];
  totalPlanned: number;
  totalSpent: number;
  totalRemaining: number;
  ratio: number | null;
  status: FinanceBudgetStatus;
  /** Spend in currencies other than the plan's, listed, never converted. */
  otherCurrencies: { currency: string; expenses: number }[];
}

export interface FinanceSummary {
  // All-time cost totals in the four original categories. Kept for the
  // dashboards and the player drawer.
  totalTraining: number;
  totalTravel: number;
  totalTournament: number;
  totalEquipment: number;
  currency: string;
  byCategory?: Record<string, number>;
  total?: number;
  // The season view.
  access?: FinanceAccessLevel;
  season?: { label: string; start: string; end: string };
  perCurrency?: FinanceCurrencyBlock[];
  budget?: FinanceBudgetSummary | null;
}

/** One cost, as a linked coach reads it. */
export interface PlayerExpense {
  id: string;
  category: FinanceExpenseCategory;
  description: string;
  amount: number;
  currency: string;
  /** "yyyy-MM-dd". */
  date: string;
  tournament?: { id: string; name: string };
}

/** GET /players/:id/finance/expenses — costs only; income is never in here. */
export interface PlayerExpenses {
  season: { label: string; start: string; end: string };
  /** The season's costs, one block per currency, never converted. */
  totals: Array<{ currency: string; entries: number; total: number; byCategory: Record<string, number> }>;
  /** Every cost on record, newest first. */
  entries: PlayerExpense[];
}

export interface FinanceAccessGrant {
  granteeId: string;
  name: string;
  role: string;
  level: FinanceGrantLevel;
  updatedAt?: string;
}

export interface FinanceAccessOverview {
  grants: FinanceAccessGrant[];
  /** Connected parents and consented guardians who hold no grant yet. */
  eligible: { id: string; name: string; role: string }[];
}

export interface FinanceTournamentCost {
  tournamentId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  byCurrency: { currency: string; total: number; byCategory: Record<string, number>; entries: number }[];
  matched: { byTournamentId: number; byDateWindow: number };
}

export interface FinanceCurrencyTotals {
  currency: string;
  entries: number;
  total: number;
  byCategory: Record<string, number>;
  previousTotal: number;
  previousByCategory: Record<string, number>;
}

/** The money engine's answer. A coach receives the `aggregate` scope: no headline, no insights. */
export interface FinanceInsights {
  version: string;
  computedAt: string;
  scope: "full" | "aggregate";
  window: { kind: "month" | "season" | "year"; days: number; from: string; to: string; previousFrom: string };
  tournaments: FinanceTournamentCost[];
  costPerTrainingHour: { currency: string; cost: number; hours: number; sessions: number; perHour: number } | null;
  stringingPerHour: { currency: string; cost: number; hours: number; jobs: number; perHour: number; source: "setups" | "finance" } | null;
  confidence: { level: "low" | "medium" | "high"; raisedBy?: string };
  headline?: FinanceCurrencyTotals | null;
  otherCurrencies?: FinanceCurrencyTotals[];
  insights?: { code: string; textEn: string; headlineNumber: number; currency: string }[];
}

// --- Equipment ---

export type ShoeSurface = "clay" | "hard" | "grass" | "indoor" | "all";

/**
 * Category-specific facts, validated per category by the server
 * (server/src/equipment/routes.ts) and drawn by src/lib/equipment/specs.
 * One flat shape: each category uses its own few keys.
 */
export interface EquipmentSpecs {
  gripSize?: string; // racket
  weightG?: number; // racket
  stringPattern?: string; // racket
  gaugeMm?: number; // string
  /** @deprecated 2026-09-21 — the length now lives on EquipmentItem.stringLengthM. Read for legacy rows, never written. */
  setLengthM?: number;
  size?: string; // shoes
  surface?: ShoeSurface; // shoes
  quantity?: number; // balls
}

export interface EquipmentItem {
  id: string;
  playerId: string;
  category: EquipmentCategory;
  name: string;
  brand?: string;
  model?: string;
  notes?: string;
  acquiredDate?: string;
  condition?: string;
  /** Null on a write clears them. */
  specs?: EquipmentSpecs | null;
  /**
   * Presence only. The picture itself comes from GET /equipment/:id/photo,
   * which answers the owner and nobody else. `photoUpdatedAt` changes the
   * cache key when the picture is replaced.
   */
  photoId?: string;
  photoUpdatedAt?: string;
  /**
   * Strings only. A SET is one pre-cut length for one racket; a REEL strings
   * many. Remaining metres come down with every restring that draws from
   * this item (the server does the deduction); `usedUpAt` is set when nothing
   * usable is left. All absent on other categories and on legacy string rows.
   */
  stringForm?: StringForm;
  stringLengthM?: number;
  stringRemainingM?: number;
  usedUpAt?: string;
}

/** A string item's form in the bag. */
export type StringForm = "set" | "reel";

/** Where the string for a job came from: a pre-cut set or cut off a reel. */
export type StringSource = "set" | "reel";

// --- String setups (one stringing job on one racket) ---
// Mirrors server/src/stringSetups/routes.ts. TENSION IS KILOGRAMS — pounds are
// derived on screen (src/lib/equipment/tension), never sent or stored.

export type StringSetupRetiredReason = "broke" | "dead" | "switched" | "other";

export interface StringSetup {
  id: string;
  playerId: string;
  /** The player's own racket (EquipmentItem id), not a catalogue product. */
  racketItemId: string;
  mainsProductId?: string;
  crossesProductId?: string;
  mainsCustomName?: string;
  crossesCustomName?: string;
  mains?: { id: string; brand: string; model: string; variant: string };
  crosses?: { id: string; brand: string; model: string; variant: string };
  tensionMainsKg: number;
  /** Absent means "same as mains" — a single-tension job. */
  tensionCrossesKg?: number;
  prestretch?: boolean;
  /** Metres that went into the frame; crosses separately for a hybrid. */
  mainsLengthM?: number;
  crossesLengthM?: number;
  mainsSource?: StringSource;
  crossesSource?: StringSource;
  /** The string items in the bag each side was cut from, when it was one of them. */
  mainsItemId?: string;
  crossesItemId?: string;
  strungAt: string; // ISO
  stringerName?: string;
  costEur?: number;
  hoursPlayed?: number;
  retiredAt?: string; // ISO
  retiredReason?: StringSetupRetiredReason;
  comfortNote?: number; // 1..5, the player's own verdict
  notes?: string;
  /** Derived by the API: no retiredAt ⇒ this is what is in the frame now. */
  isCurrent: boolean;
  /** On the current set only: due or not, against how long sets last in this racket. */
  restring?: { state: "due" | "ok" | "unknown"; dueAtHours?: number; basedOnJobs?: number };
  createdAt: string;
  updatedAt: string;
}

export interface StringSetupCreateInput {
  racketItemId: string;
  mainsCustomName?: string;
  crossesCustomName?: string;
  tensionMainsKg: number;
  tensionCrossesKg?: number;
  strungAt: string; // ISO or yyyy-MM-dd
  stringerName?: string;
  costEur?: number;
  mainsLengthM?: number;
  crossesLengthM?: number;
  mainsSource?: StringSource;
  crossesSource?: StringSource;
  /** Draw this job from these items in the bag; the server deducts the metres. */
  mainsItemId?: string;
  crossesItemId?: string;
  notes?: string;
}

/** PATCH payload. Retiring is `retiredAt` + `retiredReason`; there is no un-retire. */
export interface StringSetupUpdateInput {
  mainsCustomName?: string;
  crossesCustomName?: string;
  tensionMainsKg?: number;
  tensionCrossesKg?: number;
  strungAt?: string;
  stringerName?: string;
  costEur?: number;
  mainsLengthM?: number;
  crossesLengthM?: number;
  mainsSource?: StringSource;
  crossesSource?: StringSource;
  hoursPlayed?: number;
  retiredAt?: string;
  retiredReason?: StringSetupRetiredReason;
  comfortNote?: number;
  notes?: string;
}

// --- Training ---

export type TrainingType = "individual" | "team" | "match_practice" | "fitness" | "recovery" | "tactical";

export interface TrainingReview {
  rating: number; // 1-5
  workedOn: string;
  nextSteps: string;
  playerFeedback?: string;
  reviewedAt: string;
}

// Structured player feedback — designed for AI analysis
export type PlayerFeeling = "awful" | "bad" | "okay" | "good" | "great";

export const PLAYER_FEEDBACK_TAGS = [
  "Too easy",
  "Too hard",
  "Good pace",
  "Learned a lot",
  "Need more practice",
  "Fun session",
  "Felt tired",
  "Great coaching",
  "Too long",
  "Too short",
  "Want more of this",
  "Felt confused",
] as const;

export type PlayerFeedbackTag = typeof PLAYER_FEEDBACK_TAGS[number];

export interface PlayerSessionFeedback {
  feeling: PlayerFeeling;
  energyLevel: number; // 1-5
  tags: PlayerFeedbackTag[];
  note?: string; // max 200 chars, optional
  /** Absent only on some rows saved before this was stamped. */
  submittedAt?: string;
  /**
   * Who left it. Stamped server-side from the bearer token and never sent by
   * the client. Absent only on an old unsigned check-in from a group session,
   * which the server sends to the coach and to no player.
   */
  submittedBy?: string;
}

export interface TrainingAnalysis {
  summary: string;
  generatedAt: string;
  model?: string;
}

/**
 * Whether a player turned up.
 *
 * `undefined` is a fourth state and the most important one: it means the
 * register has not been taken. A coach who has not marked a session yet is not
 * a coach reporting an empty court, and the two must never render alike.
 */
export type AttendanceStatus = "present" | "absent" | "late" | "excused";

/** One player's attendance on one session. */
export interface TrainingAttendance {
  playerId: string;
  status?: AttendanceStatus;
  markedAt?: string;
  markedBy?: string;
  note?: string;
}

/**
 * What a coach can call one part of a session.
 *
 * The five kinds the session generator already produces (`BlockKind` in
 * `src/lib/session/types.ts`), plus `other` for the part of a session that is
 * none of them — talking through Saturday's match, say. Kept as one vocabulary
 * on purpose: a generated session drops straight into a training with no
 * translation table to drift.
 */
export type TrainingBlockKind = "warmup" | "technical" | "tactical" | "live" | "cooldown" | "other";

/**
 * One part of a session, written by the coach.
 *
 * `coachNotes` is private and the SERVER withholds it from anyone but the
 * owning coach, so it is simply absent for a player rather than present and
 * hidden.
 */
export interface TrainingBlock {
  id: string;
  order: number;
  kind: TrainingBlockKind;
  title: string;
  description?: string;
  coachNotes?: string;
  minutes?: number;
  /** Optional citation of a library drill. Most blocks have none. */
  libraryDrillId?: string;
}

/** A block as it is SENT: no id and no order — position in the array is the order. */
export type TrainingBlockInput = Omit<TrainingBlock, "id" | "order">;

/**
 * How a weekly repeat was asked for. Recorded on the first occurrence only, and
 * never expanded at read time — the occurrences are real rows.
 */
export interface TrainingRecurrence {
  freq: "weekly";
  /** 0 = Sunday … 6 = Saturday. */
  byWeekday: number[];
  /** ISO date; the repeat covers the whole of this day. */
  until: string;
  count?: number;
}

/**
 * Which occurrences of a series a change reaches. `"one"` is the default and
 * the only meaning a session that is not part of a series has.
 */
export type TrainingScope = "one" | "following" | "series";

/**
 * `scheduled | cancelled`. A cancelled session is kept, not deleted: it holds
 * its register, its review and its notes, and is shown struck through.
 */
export type TrainingStatus = "scheduled" | "cancelled";

export interface TrainingSession {
  id: string;
  title: string;
  description?: string;
  trainingType: TrainingType;
  coachId: string;
  playerIds: string[];
  /**
   * Present only once the register has been taken at least once. Absent on a
   * session nobody has marked, so `attendance?.length` is not a head count.
   */
  attendance?: TrainingAttendance[];
  /**
   * The coach's plan for the session. An empty array is "no plan written";
   * absent means the response did not carry one.
   */
  blocks?: TrainingBlock[];
  teamId?: string;
  /** Absent on sessions created before cancelling existed; treat as scheduled. */
  status?: TrainingStatus;
  /** Shared by every occurrence of one weekly repeat. */
  seriesId?: string;
  /** Set on the first occurrence of a series only. */
  recurrence?: TrainingRecurrence;
  startDate: string;
  endDate: string;
  location?: string;
  goal?: string;
  intensity?: "low" | "medium" | "high";
  notes?: string;
  coachNotes?: string;
  review?: TrainingReview;
  /**
   * One check-in per player who sent one. The server sends a player only their
   * own and the session's coach everyone's. Read it through `checkInsOf` /
   * `feedbackBy` in `src/lib/roster/playerFile.ts`.
   */
  sessionCheckIns?: PlayerSessionFeedback[];
  analysis?: TrainingAnalysis;
  createdAt: string;
}

// --- Training Requests (Player → Coach) ---

export interface TrainingRequest {
  id: string;
  playerId: string;
  playerName: string;
  coachId: string;
  coachName?: string;
  status: TrainingRequestStatus;
  preferredDate: string;
  preferredStartTime: string;
  preferredEndTime: string;
  trainingType: TrainingType;
  location?: string;
  notes?: string;
  priority?: "normal" | "high";
  /** Coach message when approving/rejecting/rescheduling */
  coachMessage?: string;
  /** Proposed reschedule fields */
  proposedDate?: string;
  proposedStartTime?: string;
  proposedEndTime?: string;
  /** Linked calendar event ID after approval */
  calendarEventId?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Notifications ---

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  /** Link to related entity for click-through */
  linkTo?: string;
  createdAt: string;
  /** Set when filed away: out of the inbox and the unread count, still reopenable. */
  archivedAt?: string;
}

export interface NotificationSettings {
  trainingReminders: boolean;
  tournamentReminders: boolean;
  requestApprovals: boolean;
  financeUpdates: boolean;
  aiInsightUpdates: boolean;
  systemNotifications: boolean;
}

// Match-prep types used to live here, backing a client-side mock that invented
// its analysis. They are gone: the real thing is served per tournament from
// server/src/conditions + server/src/ai/matchPrep, typed in
// src/api/endpoints/conditions.ts.

// --- API Response Wrappers ---

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

// --- Auth ---

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface SignUpRequest {
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  /**
   * Retained for accounts at or above the age of digital consent. Below it the
   * flag is meaningless and the guardian fields below carry the consent
   * instead — see MINOR_AGE_THRESHOLD on the server.
   */
  ageConfirmed: boolean;
  termsAccepted: boolean;
  dateOfBirth?: string;
  /** Set only when the date of birth puts the applicant below the threshold. */
  guardianName?: string;
  guardianEmail?: string;
  country?: string;
  dominantHand?: "left" | "right";
  organization?: string;
  relationToPlayer?: string;
}

// ── Parent view ────────────────────────────────────────────
/** A child this parent may read, as decided by the server. */
export interface LinkedChild {
  id: string;
  publicId: string;
  firstName: string;
  lastName: string;
}

/** A training as a parent sees it: no other participants, no coach notes. */
export interface ParentTraining {
  id: string;
  title: string;
  trainingType: TrainingType;
  status: string;
  startDate: string;
  endDate: string;
  location?: string;
  intensity?: "low" | "medium" | "high";
  isGroup: boolean;
  /** Present only for a one-to-one session. */
  goal?: string;
  description?: string;
  /** The child's own mark; absent until the coach takes the register. */
  attendance?: AttendanceStatus;
  coachName?: string;
}
