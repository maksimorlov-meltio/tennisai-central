// ============================================================
// TennisAI — Centralized Mutable Mock Data Store
// All mock service adapters read/write from here so data
// stays consistent across React Query caches and pages.
// TODO: Remove entirely when real backend is connected.
// ============================================================

import {
  addDays, addWeeks, addMonths, isBefore, isSameDay, format,
} from "date-fns";
import type {
  CalendarEvent,
  Team,
  TrainingSession, PlayerSessionFeedback,
  TrainingRequest,
  TrainingRequestStatus,
  PlayerTournament,
  FinanceEntry,
  FinanceSummary,
  EquipmentItem,
  StringSetup,
  StringSetupCreateInput,
  StringSetupUpdateInput,
  Notification,
  NotificationSettings,
  ConnectedPlayer,
} from "@/types";
import {
  mockCalendarEvents,
  mockTeams,
  mockPlayerTournaments,
  mockFinanceEntries,
  mockFinanceSummary,
  mockEquipment,
  mockStringSetups,
  mockNotifications,
  mockNotificationSettings,
} from "@/mock/data";

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

class MockStore {
  calendarEvents: CalendarEvent[] = clone(mockCalendarEvents);
  teams: Team[] = clone(mockTeams);
  trainings: TrainingSession[] = [
    { id: "tr1", title: "Morning Footwork Drills", trainingType: "individual", coachId: "c1", playerIds: ["p1", "p2"], startDate: "2026-03-10T08:00:00Z", endDate: "2026-03-10T10:00:00Z", location: "Court A", goal: "Improve lateral movement speed", intensity: "high", createdAt: "2026-03-01T00:00:00Z", review: { rating: 4, workedOn: "Lateral footwork drills, split-step timing, recovery steps", nextSteps: "Increase drill speed by 10%, add weighted vest next session", reviewedAt: "2026-03-10T10:15:00Z" } },
    { id: "tr2", title: "Serve & Return Practice", trainingType: "team", coachId: "c1", playerIds: ["p3"], teamId: "t2", startDate: "2026-03-12T09:00:00Z", endDate: "2026-03-12T11:00:00Z", location: "Court B", goal: "Consistency on second serve return", intensity: "medium", createdAt: "2026-03-01T00:00:00Z", review: { rating: 3, workedOn: "Second serve return positioning, backhand block returns", nextSteps: "Work on aggressive return stance, practice chip-and-charge", playerFeedback: "Felt good about backhand returns but forehand needs work", reviewedAt: "2026-03-12T11:10:00Z" } },
    { id: "tr3", title: "Tactical Clay Court Session", trainingType: "tactical", coachId: "c1", playerIds: ["p1"], startDate: "2026-03-15T10:00:00Z", endDate: "2026-03-15T12:00:00Z", location: "Clay Court 1", goal: "Prepare clay court strategy for City Open", intensity: "medium", notes: "Focus on heavy topspin rallies", coachNotes: "Player struggles with drop shots on clay", createdAt: "2026-03-05T00:00:00Z" },
    { id: "tr4", title: "Team Fitness Block", trainingType: "fitness", coachId: "c1", playerIds: ["p1", "p2", "p5"], teamId: "t1", startDate: "2026-03-18T07:00:00Z", endDate: "2026-03-18T09:00:00Z", location: "Gym", goal: "Endurance baseline for tournament week", intensity: "high", createdAt: "2026-03-05T00:00:00Z" },
    { id: "tr5", title: "Match Practice — Sam vs Lena", trainingType: "match_practice", coachId: "c1", playerIds: ["p2", "p3"], startDate: "2026-03-20T14:00:00Z", endDate: "2026-03-20T16:00:00Z", location: "Center Court", goal: "Simulate competitive pressure", intensity: "high", createdAt: "2026-03-08T00:00:00Z" },
  ];
  trainingRequests: TrainingRequest[] = [
    { id: "treq1", playerId: "p1", playerName: "Alex Rivera", coachId: "c1", coachName: "Jordan Smith", status: "pending", preferredDate: "2026-03-14", preferredStartTime: "09:00", preferredEndTime: "11:00", trainingType: "individual", location: "Court A", notes: "Want to focus on backhand improvement before City Open", priority: "high", createdAt: "2026-03-07T10:00:00Z", updatedAt: "2026-03-07T10:00:00Z" },
    { id: "treq2", playerId: "p2", playerName: "Sam Chen", coachId: "c1", coachName: "Jordan Smith", status: "pending", preferredDate: "2026-03-16", preferredStartTime: "14:00", preferredEndTime: "15:30", trainingType: "tactical", notes: "Need help with net approach patterns", createdAt: "2026-03-07T14:00:00Z", updatedAt: "2026-03-07T14:00:00Z" },
    { id: "treq3", playerId: "p1", playerName: "Alex Rivera", coachId: "c1", coachName: "Jordan Smith", status: "approved", preferredDate: "2026-03-10", preferredStartTime: "08:00", preferredEndTime: "10:00", trainingType: "fitness", location: "Gym", coachMessage: "Great idea, let's do it!", calendarEventId: "e6", createdAt: "2026-03-05T08:00:00Z", updatedAt: "2026-03-06T09:00:00Z" },
  ];
  playerTournaments: PlayerTournament[] = clone(mockPlayerTournaments);
  financeEntries: FinanceEntry[] = clone(mockFinanceEntries);
  equipment: EquipmentItem[] = clone(mockEquipment);
  stringSetups: StringSetup[] = clone(mockStringSetups);
  notifications: Notification[] = clone(mockNotifications);
  notificationSettings: NotificationSettings = clone(mockNotificationSettings);

  private nextId(prefix: string) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  // ─── Calendar ───

  /** Expand a single recurring event into virtual occurrences */
  private expandRecurrence(event: CalendarEvent): CalendarEvent[] {
    if (!event.recurrence) return [event];

    const { frequency, endType, count, until, exceptions = [] } = event.recurrence;
    const start = new Date(event.startDate);
    const end = new Date(event.endDate);
    const duration = end.getTime() - start.getTime();
    const maxOccurrences = endType === "count" ? (count ?? 30) : 90;
    const untilDate = endType === "until" && until ? new Date(until) : addDays(new Date(), 180);

    const advanceFn = (d: Date, n: number) => {
      switch (frequency) {
        case "daily": return addDays(d, n);
        case "weekly": return addWeeks(d, n);
        case "biweekly": return addWeeks(d, n * 2);
        case "monthly": return addMonths(d, n);
      }
    };

    const results: CalendarEvent[] = [];
    for (let i = 0; i < maxOccurrences; i++) {
      const occStart = advanceFn(start, i);
      if (isBefore(untilDate, occStart)) break;

      const occDateKey = format(occStart, "yyyy-MM-dd");
      if (exceptions.includes(occDateKey)) continue;

      const occEnd = new Date(occStart.getTime() + duration);
      results.push({
        ...event,
        id: i === 0 ? event.id : `${event.id}_occ_${i}`,
        startDate: occStart.toISOString(),
        endDate: occEnd.toISOString(),
        recurrenceParentId: i === 0 ? undefined : event.id,
        recurrenceIndex: i,
      });
    }
    return results;
  }

  getCalendarEvents() {
    const expanded: CalendarEvent[] = [];
    for (const event of this.calendarEvents) {
      expanded.push(...this.expandRecurrence(event));
    }
    return clone(expanded);
  }

  getCalendarEvent(id: string) {
    // Check direct match first
    const direct = this.calendarEvents.find((e) => e.id === id);
    if (direct) return clone(direct);
    // Check if it's a virtual occurrence
    const allExpanded = this.getCalendarEvents();
    return clone(allExpanded.find((e) => e.id === id));
  }

  createCalendarEvent(event: Omit<CalendarEvent, "id">) {
    const newEvent = { ...event, id: this.nextId("e") } as CalendarEvent;
    this.calendarEvents.push(newEvent);
    return clone(newEvent);
  }

  updateCalendarEvent(id: string, updates: Partial<CalendarEvent>) {
    // If it's a virtual occurrence, find the parent
    const parentId = id.includes("_occ_") ? id.split("_occ_")[0] : id;
    const idx = this.calendarEvents.findIndex((e) => e.id === parentId);
    if (idx === -1) throw new Error("Event not found");
    this.calendarEvents[idx] = { ...this.calendarEvents[idx], ...updates };
    return clone(this.calendarEvents[idx]);
  }

  /** Add an exception date to a recurring event (for "this event only" delete) */
  addRecurrenceException(parentId: string, exceptionDate: string) {
    const idx = this.calendarEvents.findIndex((e) => e.id === parentId);
    if (idx === -1) throw new Error("Event not found");
    const event = this.calendarEvents[idx];
    if (!event.recurrence) return;
    const exceptions = event.recurrence.exceptions ?? [];
    if (!exceptions.includes(exceptionDate)) {
      exceptions.push(exceptionDate);
    }
    event.recurrence = { ...event.recurrence, exceptions };
  }

  deleteCalendarEvent(id: string) {
    this.calendarEvents = this.calendarEvents.filter((e) => e.id !== id);
  }

  // ─── Teams ───
  getTeams() { return clone(this.teams); }
  getTeam(id: string) { return clone(this.teams.find((t) => t.id === id)); }
  createTeam(data: { name: string; coachId: string; description?: string }) {
    const team: Team = { id: this.nextId("t"), name: data.name, coachId: data.coachId, players: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.teams.push(team);
    return clone(team);
  }
  updateTeam(id: string, updates: Partial<Team>) {
    const idx = this.teams.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Team not found");
    this.teams[idx] = { ...this.teams[idx], ...updates, updatedAt: new Date().toISOString() };
    return clone(this.teams[idx]);
  }
  deleteTeam(id: string) { this.teams = this.teams.filter((t) => t.id !== id); }
  addTeamMember(teamId: string, player: ConnectedPlayer) {
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw new Error("Team not found");
    if (!team.players.some((p) => p.id === player.id)) {
      team.players.push(clone(player));
      team.updatedAt = new Date().toISOString();
    }
    return clone(team);
  }
  removeTeamMember(teamId: string, playerId: string) {
    const team = this.teams.find((t) => t.id === teamId);
    if (!team) throw new Error("Team not found");
    team.players = team.players.filter((p) => p.id !== playerId);
    team.updatedAt = new Date().toISOString();
    return clone(team);
  }

  // ─── Trainings ───
  getTrainings() { return clone(this.trainings); }
  getTraining(id: string) { return clone(this.trainings.find((t) => t.id === id)); }
  /**
   * A weekly `recurrence` creates ONE session here, not a materialised series.
   *
   * This mock exists so the frontend runs and is tested with no API; it is not
   * a second implementation of the server's rules, and half a copy of the
   * expansion maths would be a thing to keep in step for no gain. The rule is
   * still stored, so mock mode can say "repeats weekly" truthfully — there is
   * simply one row behind it. Against the real API the same request produces
   * every occurrence.
   */
  createTraining(data: Omit<TrainingSession, "id" | "createdAt">) {
    const training: TrainingSession = {
      status: "scheduled",
      ...data,
      id: this.nextId("tr"),
      createdAt: new Date().toISOString(),
    };
    this.trainings.push(training);
    return clone(training);
  }
  updateTraining(id: string, updates: Partial<TrainingSession>) {
    const idx = this.trainings.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Training not found");
    this.trainings[idx] = { ...this.trainings[idx], ...updates };
    return clone(this.trainings[idx]);
  }
  /** One check-in per player, as PATCH /trainings/:id/feedback keeps them. */
  saveCheckIn(id: string, feedback: PlayerSessionFeedback) {
    const session = this.trainings.find((t) => t.id === id);
    if (!session) throw new Error("Training not found");
    const by = feedback.submittedBy ?? (session.playerIds.length === 1 ? session.playerIds[0] : undefined);
    const others = (session.sessionCheckIns ?? []).filter((c) => c.submittedBy !== by);
    return this.updateTraining(id, { sessionCheckIns: [...others, { ...feedback, submittedBy: by }] });
  }
  /**
   * Copy a session and its plan to a new date, leaving behind everything that
   * is a statement about the session that already happened: the register, the
   * review, the player's feedback and the analysis. Mirrors what
   * `POST /api/trainings/:id/duplicate` does on the server.
   */
  duplicateTraining(id: string, startDate: string, endDate?: string) {
    const source = this.trainings.find((t) => t.id === id);
    if (!source) throw new Error("Training not found");
    const length = new Date(source.endDate).getTime() - new Date(source.startDate).getTime();
    const {
      id: _id,
      createdAt: _createdAt,
      attendance: _attendance,
      review: _review,
      sessionCheckIns: _sessionCheckIns,
      analysis: _analysis,
      seriesId: _seriesId,
      recurrence: _recurrence,
      ...carried
    } = source;
    return this.createTraining({
      ...carried,
      status: "scheduled",
      startDate,
      endDate: endDate ?? new Date(new Date(startDate).getTime() + length).toISOString(),
      // The plan travels, with fresh ids so the copy is its own object.
      blocks: (source.blocks ?? []).map((b, i) => ({ ...b, id: this.nextId("blk"), order: i })),
    });
  }
  deleteTraining(id: string) { this.trainings = this.trainings.filter((t) => t.id !== id); }

  // ─── Training Requests ───
  getTrainingRequests() { return clone(this.trainingRequests); }
  getTrainingRequest(id: string) { return clone(this.trainingRequests.find((r) => r.id === id)); }
  createTrainingRequest(data: Omit<TrainingRequest, "id" | "createdAt" | "updatedAt" | "status">) {
    const req: TrainingRequest = { ...data, id: this.nextId("treq"), status: "pending", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    this.trainingRequests.push(req);
    // Notification for coach
    this.addNotification({ userId: data.coachId, type: "training_request_created", title: "New Training Request", message: `${data.playerName} requested a ${data.trainingType} session on ${data.preferredDate}`, read: false, linkTo: "/training-requests" });
    return clone(req);
  }
  approveTrainingRequest(id: string, coachMessage?: string) {
    const idx = this.trainingRequests.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Request not found");
    const req = this.trainingRequests[idx];
    req.status = "approved";
    req.coachMessage = coachMessage;
    req.updatedAt = new Date().toISOString();
    // Create calendar event
    const startDate = new Date(`${req.preferredDate}T${req.preferredStartTime}:00Z`).toISOString();
    const endDate = new Date(`${req.preferredDate}T${req.preferredEndTime}:00Z`).toISOString();
    const event = this.createCalendarEvent({
      title: `Training: ${req.playerName}`,
      type: "training",
      state: "confirmed",
      startDate,
      endDate,
      location: req.location,
      playerId: req.playerId,
      playerName: req.playerName,
      createdBy: req.coachId,
      createdByRole: "coach",
      trainingRequestId: id,
    });
    req.calendarEventId = event.id;
    // Notification for player
    this.addNotification({ userId: req.playerId, type: "training_request_approved", title: "Training Request Approved", message: `Your ${req.trainingType} request for ${req.preferredDate} was approved${coachMessage ? `: "${coachMessage}"` : ""}`, read: false, linkTo: "/calendar" });
    return clone(req);
  }
  rejectTrainingRequest(id: string, coachMessage?: string) {
    const idx = this.trainingRequests.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Request not found");
    const req = this.trainingRequests[idx];
    req.status = "rejected";
    req.coachMessage = coachMessage;
    req.updatedAt = new Date().toISOString();
    this.addNotification({ userId: req.playerId, type: "training_request_rejected", title: "Training Request Declined", message: `Your ${req.trainingType} request for ${req.preferredDate} was declined${coachMessage ? `: "${coachMessage}"` : ""}`, read: false, linkTo: "/training-requests" });
    return clone(req);
  }
  rescheduleTrainingRequest(id: string, data: { proposedDate: string; proposedStartTime: string; proposedEndTime: string; coachMessage?: string }) {
    const idx = this.trainingRequests.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Request not found");
    const req = this.trainingRequests[idx];
    req.status = "reschedule_proposed";
    req.proposedDate = data.proposedDate;
    req.proposedStartTime = data.proposedStartTime;
    req.proposedEndTime = data.proposedEndTime;
    req.coachMessage = data.coachMessage;
    req.updatedAt = new Date().toISOString();
    this.addNotification({ userId: req.playerId, type: "training_request_rescheduled", title: "New Time Proposed", message: `Coach proposed ${data.proposedDate} ${data.proposedStartTime}–${data.proposedEndTime} for your ${req.trainingType} session`, read: false, linkTo: "/training-requests" });
    return clone(req);
  }
  cancelTrainingRequest(id: string) {
    const idx = this.trainingRequests.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Request not found");
    this.trainingRequests[idx].status = "cancelled";
    this.trainingRequests[idx].updatedAt = new Date().toISOString();
    return clone(this.trainingRequests[idx]);
  }

  // ─── Hidden Tournaments (per-session "eliminate from suggestions") ───
  hiddenTournamentIds: string[] = [];
  getHiddenTournaments() { return clone(this.hiddenTournamentIds); }
  hideTournament(tournamentId: string) {
    if (!this.hiddenTournamentIds.includes(tournamentId)) {
      this.hiddenTournamentIds.push(tournamentId);
    }
    return clone(this.hiddenTournamentIds);
  }
  unhideTournament(tournamentId: string) {
    this.hiddenTournamentIds = this.hiddenTournamentIds.filter((id) => id !== tournamentId);
    return clone(this.hiddenTournamentIds);
  }

  // ─── Player Tournaments ───
  getPlayerTournaments() { return clone(this.playerTournaments); }
  addPlayerTournament(data: Omit<PlayerTournament, "id">) {
    const pt = { ...data, id: this.nextId("pt") };
    this.playerTournaments.push(pt);
    return clone(pt);
  }
  updatePlayerTournament(id: string, updates: Partial<PlayerTournament>) {
    const idx = this.playerTournaments.findIndex((pt) => pt.id === id);
    if (idx === -1) throw new Error("Player tournament not found");
    this.playerTournaments[idx] = { ...this.playerTournaments[idx], ...updates };
    return clone(this.playerTournaments[idx]);
  }

  // ─── Finance ───
  getFinanceEntries(playerId?: string) {
    const entries = playerId ? this.financeEntries.filter((f) => f.playerId === playerId) : this.financeEntries;
    return clone(entries);
  }
  getFinanceSummary(playerId?: string): FinanceSummary {
    const entries = playerId ? this.financeEntries.filter((f) => f.playerId === playerId) : this.financeEntries;
    const year = String(new Date().getFullYear());
    const costs = entries.filter((e) => (e.kind ?? "expense") === "expense");
    const currency = costs[0]?.currency ?? "EUR";
    const sum = (cat: string) =>
      costs.filter((e) => e.category === cat && e.currency === currency).reduce((s, e) => s + e.amount, 0);
    const blocks = new Map<string, NonNullable<FinanceSummary["perCurrency"]>[number]>();
    for (const e of costs.filter((c) => c.date.startsWith(year))) {
      const b = blocks.get(e.currency) ?? { currency: e.currency, entries: 0, income: 0, expenses: 0, net: 0, byCategory: {}, incomeByCategory: {} };
      b.entries += 1;
      b.expenses += e.amount;
      b.net -= e.amount;
      b.byCategory[e.category] = (b.byCategory[e.category] ?? 0) + e.amount;
      blocks.set(e.currency, b);
    }
    return {
      totalTraining: sum("training"),
      totalTravel: sum("travel"),
      totalTournament: sum("tournament"),
      totalEquipment: sum("equipment"),
      currency,
      season: { label: year, start: `${year}-01-01`, end: `${year}-12-31` },
      perCurrency: [...blocks.values()],
    };
  }
  createFinanceEntry(data: Omit<FinanceEntry, "id" | "createdAt">) {
    const entry: FinanceEntry = { kind: "expense", ...data, id: this.nextId("f"), createdAt: new Date().toISOString() };
    this.financeEntries.push(entry);
    return clone(entry);
  }
  updateFinanceEntry(id: string, data: Partial<FinanceEntry>) {
    const idx = this.financeEntries.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error("Entry not found");
    this.financeEntries[idx] = { ...this.financeEntries[idx], ...data, updatedAt: new Date().toISOString() };
    return clone(this.financeEntries[idx]);
  }
  deleteFinanceEntry(id: string) {
    this.financeEntries = this.financeEntries.filter((f) => f.id !== id);
  }

  // ─── Equipment ───
  getEquipment(playerId?: string) {
    const items = playerId ? this.equipment.filter((e) => e.playerId === playerId) : this.equipment;
    return clone(items);
  }
  createEquipmentItem(data: Omit<EquipmentItem, "id">) {
    const item: EquipmentItem = { ...data, id: this.nextId("eq") };
    this.equipment.push(item);
    return clone(item);
  }
  updateEquipmentItem(id: string, updates: Partial<EquipmentItem>) {
    const idx = this.equipment.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error("Equipment not found");
    this.equipment[idx] = { ...this.equipment[idx], ...updates };
    return clone(this.equipment[idx]);
  }
  deleteEquipmentItem(id: string) {
    this.equipment = this.equipment.filter((e) => e.id !== id);
    // Cascade, as the database does: a racket's stringing history goes with it.
    this.stringSetups = this.stringSetups.filter((s) => s.racketItemId !== id);
  }

  // ─── String setups (kilograms, like the API) ───
  getStringSetups(playerId: string) {
    return clone(
      this.stringSetups
        .filter((s) => s.playerId === playerId)
        .sort((a, b) => new Date(b.strungAt).getTime() - new Date(a.strungAt).getTime()),
    );
  }
  createStringSetup(playerId: string, data: StringSetupCreateInput) {
    const racket = this.equipment.find((e) => e.id === data.racketItemId);
    if (!racket) throw new Error("Racket not found");
    if (racket.playerId !== playerId) throw new Error("That racket does not belong to this player");
    // Draw from the bag the way the server does: a set is used up outright,
    // a reel loses the metres (both sides summed when cut from one reel).
    const draws = [
      ...(data.mainsItemId ? [{ itemId: data.mainsItemId, m: data.mainsLengthM }] : []),
      ...(data.crossesItemId ? [{ itemId: data.crossesItemId, m: data.crossesLengthM }] : []),
    ];
    const names: Partial<StringSetup> = {};
    for (const itemId of new Set(draws.map((d) => d.itemId))) {
      const item = this.equipment.find((e) => e.id === itemId);
      if (!item || item.playerId !== playerId) throw new Error("That string is not in this player's bag");
      if (item.category !== "string") throw new Error(`${item.name} is not a string`);
      if (item.usedUpAt) throw new Error(`${item.name} is already used up`);
      const left = item.stringRemainingM ?? item.stringLengthM ?? 0;
      let next = left;
      if (item.stringForm === "reel") {
        const need = draws.filter((d) => d.itemId === itemId).reduce((sum, d) => {
          if (d.m === undefined) throw new Error(`Enter how many metres were cut from ${item.name}`);
          return sum + d.m;
        }, 0);
        if (need > left + 1e-9) throw new Error(`${item.name} has only ${Math.round(left * 10) / 10} m left, not enough for ${need} m`);
        next = left - need;
      } else if (item.stringForm === "set") {
        next = 0;
      }
      if (item.stringForm) {
        item.stringRemainingM = next;
        item.usedUpAt = next < 0.5 ? new Date().toISOString() : undefined;
      }
      if (itemId === data.mainsItemId) { names.mainsCustomName = data.mainsCustomName ?? item.name; names.mainsSource = data.mainsSource ?? item.stringForm; }
      if (itemId === data.crossesItemId) { names.crossesCustomName = data.crossesCustomName ?? item.name; names.crossesSource = data.crossesSource ?? item.stringForm; }
    }
    const now = new Date().toISOString();
    const setup: StringSetup = {
      ...data,
      ...names,
      id: this.nextId("ss"),
      playerId,
      strungAt: new Date(data.strungAt).toISOString(),
      isCurrent: true,
      createdAt: now,
      updatedAt: now,
    };
    this.stringSetups.push(setup);
    return clone(setup);
  }
  updateStringSetup(id: string, updates: StringSetupUpdateInput) {
    const idx = this.stringSetups.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error("String setup not found");
    const merged: StringSetup = { ...this.stringSetups[idx], ...updates, updatedAt: new Date().toISOString() };
    merged.isCurrent = !merged.retiredAt;
    this.stringSetups[idx] = merged;
    return clone(merged);
  }
  deleteStringSetup(id: string) {
    const setup = this.stringSetups.find((s) => s.id === id);
    // The metres go back on what the job drew from, if it is still in the bag.
    if (setup) {
      const draws = [
        ...(setup.mainsItemId ? [{ itemId: setup.mainsItemId, m: setup.mainsLengthM ?? 0 }] : []),
        ...(setup.crossesItemId ? [{ itemId: setup.crossesItemId, m: setup.crossesLengthM ?? 0 }] : []),
      ];
      for (const itemId of new Set(draws.map((d) => d.itemId))) {
        const item = this.equipment.find((e) => e.id === itemId);
        if (!item?.stringForm) continue;
        const total = item.stringLengthM ?? 0;
        const back = draws.filter((d) => d.itemId === itemId).reduce((sum, d) => sum + d.m, 0);
        const left = item.stringForm === "set" ? total : Math.min(total, (item.stringRemainingM ?? 0) + back);
        item.stringRemainingM = left;
        if (left >= 0.5) item.usedUpAt = undefined;
      }
    }
    this.stringSetups = this.stringSetups.filter((s) => s.id !== id);
  }

  // ─── Notifications ───
  getNotifications(userId?: string) {
    const notifs = userId ? this.notifications.filter((n) => n.userId === userId) : this.notifications;
    return clone(notifs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  }
  markNotificationRead(id: string) {
    const n = this.notifications.find((n) => n.id === id);
    if (n) n.read = true;
  }
  markAllNotificationsRead(userId: string) {
    // Archived rows are already dealt with; this is about the inbox.
    this.notifications.filter((n) => n.userId === userId && !n.archivedAt).forEach((n) => { n.read = true; });
  }
  archiveNotification(id: string) {
    const n = this.notifications.find((n) => n.id === id);
    if (!n) return null;
    n.archivedAt = new Date().toISOString();
    n.read = true;
    return clone(n);
  }
  unarchiveNotification(id: string) {
    const n = this.notifications.find((n) => n.id === id);
    if (!n) return null;
    delete n.archivedAt;
    return clone(n);
  }
  deleteNotification(id: string) {
    this.notifications = this.notifications.filter((n) => n.id !== id);
  }
  addNotification(data: Omit<Notification, "id" | "createdAt">) {
    const notif: Notification = { ...data, id: this.nextId("n"), createdAt: new Date().toISOString() };
    this.notifications.unshift(notif);
    return clone(notif);
  }
  getNotificationSettings() { return clone(this.notificationSettings); }
  updateNotificationSettings(updates: Partial<NotificationSettings>) {
    this.notificationSettings = { ...this.notificationSettings, ...updates };
    return clone(this.notificationSettings);
  }
}

export const mockStore = new MockStore();
