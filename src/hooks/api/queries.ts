// ============================================================
// TennisAI — React Query Hooks for all domain services
// Centralized data fetching, mutation, and cache invalidation
// ============================================================

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { trainingsApi } from "@/api/endpoints/trainings";
import { trainingRequestsApi } from "@/api/endpoints/trainingRequests";
import { teamsApi } from "@/api/endpoints/teams";
import { calendarApi } from "@/api/endpoints/calendar";
import {
  tournamentsApi,
  homeCountryApi,
  type TournamentQuery,
  type NewTournament,
} from "@/api/endpoints/tournaments";
import { hiddenTournamentsApi } from "@/api/endpoints/hiddenTournaments";
import { financeApi, type InsightsWindow } from "@/api/endpoints/finance";
import { equipmentApi } from "@/api/endpoints/equipment";
import { stringSetupsApi } from "@/api/endpoints/stringSetups";
import { notificationsApi } from "@/api/endpoints/notifications";
import { profileApi, calendarPreferencesApi, type CalendarPreferences } from "@/api/endpoints/profile";
import { trainingPlansApi } from "@/api/endpoints/trainingPlans";
import type { TrainingSession, TrainingScope, TrainingRequest, Team, CalendarEvent, PlayerTournament, FinanceEntryInput, FinanceBudgetInput, FinanceGrantLevel, EquipmentItem, StringSetup, StringSetupCreateInput, StringSetupUpdateInput, Notification, NotificationSettings, ConnectedPlayer, User, TrainingPlanCreateInput, PlayerSessionFeedback } from "@/types";
import { toastSuccess, toastError } from "@/lib/feedback";
import { timeLeft } from "@/lib/tournamentPlanning";

// ─── Query Keys ───
export const queryKeys = {
  trainings: ["trainings"] as const,
  trainingRequests: ["trainingRequests"] as const,
  teams: ["teams"] as const,
  calendarEvents: ["calendarEvents"] as const,
  // The bare key stays exactly `["tournaments"]` so the unfiltered callers
  // (calendar, command palette, tournament detail) keep their cache entry, and
  // so `invalidateQueries({ queryKey: queryKeys.tournaments })` still matches
  // every filtered variant by prefix.
  tournaments: ["tournaments"] as const,
  tournamentFacets: (query: TournamentQuery) => ["tournamentFacets", query] as const,
  tournamentScope: ["tournamentScope"] as const,
  countries: ["countries"] as const,
  homeCountry: (playerId: string) => ["homeCountry", playerId] as const,
  playerTournaments: ["playerTournaments"] as const,
  hiddenTournaments: ["hidden-tournaments"] as const,
  finance: (playerId: string) => ["finance", playerId] as const,
  financeSummary: (playerId: string) => ["financeSummary", playerId] as const,
  equipment: (playerId: string) => ["equipment", playerId] as const,
  stringSetups: (playerId: string) => ["stringSetups", playerId] as const,
  notifications: (userId: string) => ["notifications", userId] as const,
  notificationPrefs: ["notificationPrefs"] as const,
  calendarPrefs: ["calendarPrefs"] as const,
  trainingPlans: ["trainingPlans"] as const,
};

function useInvalidateRelated() {
  const qc = useQueryClient();
  return {
    training: () => {
      qc.invalidateQueries({ queryKey: queryKeys.trainings });
      qc.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
    trainingRequest: () => {
      qc.invalidateQueries({ queryKey: queryKeys.trainingRequests });
      qc.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    calendar: () => {
      qc.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
    team: () => {
      qc.invalidateQueries({ queryKey: queryKeys.teams });
    },
    tournament: () => {
      qc.invalidateQueries({ queryKey: queryKeys.playerTournaments });
      qc.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    },
    finance: (playerId: string) => {
      qc.invalidateQueries({ queryKey: queryKeys.finance(playerId) });
      qc.invalidateQueries({ queryKey: queryKeys.financeSummary(playerId) });
    },
    equipment: (playerId: string) => {
      qc.invalidateQueries({ queryKey: ["stringAdvice", playerId] });
      qc.invalidateQueries({ queryKey: queryKeys.equipment(playerId) });
      // Deleting a racket takes its stringing history with it.
      qc.invalidateQueries({ queryKey: queryKeys.stringSetups(playerId) });
    },
    stringSetups: (playerId: string) => {
      qc.invalidateQueries({ queryKey: queryKeys.stringSetups(playerId) });
      // Venue advice starts from the last logged tension.
      qc.invalidateQueries({ queryKey: ["stringAdvice", playerId] });
      // A match shows the tension that was in the racket on its day, and the
      // statistics split by it — both are read from this history.
      qc.invalidateQueries({ queryKey: ["matches"] });
      qc.invalidateQueries({ queryKey: ["matchStats"] });
    },
    notifications: (userId: string) => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications(userId) });
    },
  };
}

// ─── Training Hooks ───

export function useTrainings() {
  return useQuery({
    queryKey: queryKeys.trainings,
    queryFn: async () => (await trainingsApi.getTrainings()).data,
  });
}

export function useCreateTraining() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: Omit<TrainingSession, "id" | "createdAt">) => trainingsApi.createTraining(data),
    onSuccess: () => { inv.training(); toastSuccess("toast.training.created"); },
    onError: (e: unknown) => toastError("toast.training.createFailed", e),
  });
}

export function useUpdateTraining() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data, scope }: { id: string; data: Partial<TrainingSession>; scope?: TrainingScope }) =>
      trainingsApi.updateTraining(id, data, scope),
    onSuccess: (_result, vars) => {
      inv.training();
      // "Cancelled" is not "updated". A coach who calls off next Tuesday and is
      // told "Training updated" has to go and check what actually happened.
      toastSuccess(vars.data.status === "cancelled" ? "toast.training.cancelled" : "toast.training.updated");
    },
    onError: (e: unknown) => toastError("toast.training.updateFailed", e),
  });
}

export function useDeleteTraining() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, scope }: { id: string; scope?: TrainingScope }) =>
      trainingsApi.deleteTraining(id, scope),
    onSuccess: () => { inv.training(); toastSuccess("toast.training.deleted"); },
    onError: (e: unknown) => toastError("toast.training.deleteFailed", e),
  });
}

/** Repeat a session on a new date — the coach's commonest real action. */
export function useDuplicateTraining() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, startDate, endDate }: { id: string; startDate: string; endDate?: string }) =>
      trainingsApi.duplicateTraining(id, startDate, endDate),
    onSuccess: () => { inv.training(); toastSuccess("toast.training.duplicated"); },
    onError: (e: unknown) => toastError("toast.training.duplicateFailed", e),
  });
}

/**
 * A player saving their own feedback. Separate from `useUpdateTraining`
 * because it hits a separate, player-scoped route — the general training PATCH
 * is coach-only server-side, and routing feedback through it 403d for the one
 * role that writes it.
 */
export function useSaveTrainingFeedback() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, feedback }: { id: string; feedback: PlayerSessionFeedback }) =>
      trainingsApi.saveFeedback(id, feedback),
    onSuccess: () => { inv.training(); toastSuccess("toast.training.feedbackSaved"); },
    onError: (e: unknown) => toastError("toast.training.feedbackFailed", e),
  });
}

export function useAnalyzeTraining() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (id: string) => trainingsApi.analyzeTraining(id),
    onSuccess: () => { inv.training(); toastSuccess("toast.training.analysisReady"); },
    // `Error`, not `unknown` like its neighbours: TrainingsPage reads
    // `analyzeMut.error?.message` inline, and annotating this handler `unknown`
    // widens the mutation's error type to match, which is what forced an
    // `as any` at that read. `Error` is react-query's own default and the shape
    // `ApiError` has; the optional chain still covers the mock endpoints'
    // plain `{ status, message }` throws. Annotation only — erased at runtime.
    onError: (e: Error) => toastError("toast.training.analyzeFailed", e),
  });
}

// ─── Training Request Hooks ───

export function useTrainingRequests() {
  return useQuery({
    queryKey: queryKeys.trainingRequests,
    queryFn: async () => (await trainingRequestsApi.getRequests()).data,
  });
}

export function useCreateTrainingRequest() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: Omit<TrainingRequest, "id" | "createdAt" | "updatedAt" | "status">) => trainingRequestsApi.createRequest(data),
    onSuccess: () => { inv.trainingRequest(); toastSuccess("toast.request.sent"); },
    onError: (e: unknown) => toastError("toast.request.sendFailed", e),
  });
}

export function useApproveTrainingRequest() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, coachMessage }: { id: string; coachMessage?: string }) => trainingRequestsApi.approve(id, coachMessage),
    onSuccess: () => { inv.trainingRequest(); toastSuccess("toast.request.approved"); },
    onError: (e: unknown) => toastError("toast.request.approveFailed", e),
  });
}

export function useRejectTrainingRequest() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, coachMessage }: { id: string; coachMessage?: string }) => trainingRequestsApi.reject(id, coachMessage),
    onSuccess: () => { inv.trainingRequest(); toastSuccess("toast.request.declined"); },
    onError: (e: unknown) => toastError("toast.request.declineFailed", e),
  });
}

export function useRescheduleTrainingRequest() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { proposedDate: string; proposedStartTime: string; proposedEndTime: string; coachMessage?: string } }) =>
      trainingRequestsApi.reschedule(id, data),
    onSuccess: () => { inv.trainingRequest(); toastSuccess("toast.request.rescheduled"); },
    onError: (e: unknown) => toastError("toast.request.rescheduleFailed", e),
  });
}

export function useCancelTrainingRequest() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (id: string) => trainingRequestsApi.cancel(id),
    onSuccess: () => { inv.trainingRequest(); toastSuccess("toast.request.cancelled"); },
    onError: (e: unknown) => toastError("toast.request.cancelFailed", e),
  });
}

// ─── Team Hooks ───

export function useTeams() {
  return useQuery({
    queryKey: queryKeys.teams,
    queryFn: async () => (await teamsApi.getTeams()).data,
  });
}

export function useCreateTeam() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: { name: string; coachId: string; description?: string }) => teamsApi.createTeam(data),
    onSuccess: () => { inv.team(); toastSuccess("toast.team.created"); },
    onError: (e: unknown) => toastError("toast.team.createFailed", e),
  });
}

// ─── Training plans (saved from the Session Builder) ───
export function useTrainingPlans() {
  return useQuery({
    queryKey: queryKeys.trainingPlans,
    queryFn: async () => (await trainingPlansApi.list()).data,
  });
}

export function useCreateTrainingPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TrainingPlanCreateInput) => trainingPlansApi.create(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.trainingPlans });
      toastSuccess("toast.plan.saved");
    },
    onError: (e: unknown) => toastError("toast.plan.saveFailed", e),
  });
}

// Optimistic: renaming a team is a field patch on a row the coach is looking
// at, and the rename dialog closes on submit — without this the old name would
// sit on the card for a round trip. Restored verbatim if the save fails.
export function useUpdateTeam() {
  const qc = useQueryClient();
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Team> }) => teamsApi.updateTeam(id, data),
    onMutate: async ({ id, data }) => {
      await qc.cancelQueries({ queryKey: queryKeys.teams });
      const previous = qc.getQueryData<Team[]>(queryKeys.teams);
      qc.setQueryData<Team[]>(queryKeys.teams, (old) =>
        old?.map((team) => (team.id === id ? { ...team, ...data } : team)),
      );
      return { previous };
    },
    onSuccess: () => { toastSuccess("toast.team.updated"); },
    onError: (e: unknown, _vars, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(queryKeys.teams, ctx.previous);
      toastError("toast.team.updateFailed", e);
    },
    onSettled: () => { inv.team(); },
  });
}

export function useDeleteTeam() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (id: string) => teamsApi.deleteTeam(id),
    onSuccess: () => { inv.team(); toastSuccess("toast.team.deleted"); },
    onError: (e: unknown) => toastError("toast.team.deleteFailed", e),
  });
}

/** Under the `teams` key, so any change to a team refreshes its numbers too. */
export function useTeamOverview(teamId: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.teams, teamId, "overview"],
    queryFn: async () => (await teamsApi.getOverview(teamId!)).data,
    enabled: !!teamId,
    // A coach comes back here straight after taking a register.
    staleTime: 0,
  });
}

export function useAddTeamMembers() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ teamId, players }: { teamId: string; players: ConnectedPlayer[] }) => teamsApi.addTeamMembers(teamId, players),
    onSuccess: (_res, { players }) => { inv.team(); toastSuccess("toast.team.playersAdded", { count: players.length }); },
    onError: (e: unknown) => toastError("toast.team.addPlayersFailed", e),
  });
}

export function useRemoveTeamMember() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ teamId, playerId }: { teamId: string; playerId: string }) => teamsApi.removeTeamMember(teamId, playerId),
    onSuccess: () => { inv.team(); toastSuccess("toast.team.playerRemoved"); },
    onError: (e: unknown) => toastError("toast.team.removePlayerFailed", e),
  });
}

// ─── Calendar Hooks ───

export function useCalendarEvents() {
  return useQuery({
    queryKey: queryKeys.calendarEvents,
    queryFn: async () => (await calendarApi.getEvents()).data,
  });
}

export function useCreateCalendarEvent() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: Omit<CalendarEvent, "id">) => calendarApi.createEvent(data),
    onSuccess: () => { inv.calendar(); toastSuccess("toast.event.created"); },
    onError: (e: unknown) => toastError("toast.event.createFailed", e),
  });
}

export function useUpdateCalendarEvent() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CalendarEvent> }) => calendarApi.updateEvent(id, data),
    onSuccess: () => { inv.calendar(); toastSuccess("toast.event.updated"); },
    onError: (e: unknown) => toastError("toast.event.updateFailed", e),
  });
}

export function useDeleteCalendarEvent() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (id: string) => calendarApi.deleteEvent(id),
    onSuccess: () => { inv.calendar(); toastSuccess("toast.event.deleted"); },
    onError: (e: unknown) => toastError("toast.event.deleteFailed", e),
  });
}

// ─── Tournament Hooks ───

/**
 * The catalog, narrowed on the server.
 *
 * Called with no argument it is the query it always was — the whole date
 * window — which is what the calendar, the command palette and the tournament
 * detail page need, since they look their row up in the list. Called with a
 * query it fetches only the page asked for.
 *
 * `placeholderData` keeps the previous page on screen while the next one
 * arrives, so changing a filter does not blank the grid.
 */
export function useTournaments(query?: TournamentQuery, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: query ? [...queryKeys.tournaments, query] : queryKeys.tournaments,
    queryFn: async () => (await tournamentsApi.getTournaments(query)).data,
    enabled: options?.enabled ?? true,
    placeholderData: (previous) => previous,
  });
}

/**
 * What there is to filter BY, aggregated over the whole date window.
 *
 * Separate from the row query on purpose: the option lists must not shrink as
 * the list shrinks, which is what happened when the page built its dropdowns
 * from whichever rows it happened to be holding.
 */
export function useTournamentFacets(query: TournamentQuery = {}) {
  return useQuery({
    queryKey: queryKeys.tournamentFacets(query),
    queryFn: async () => (await tournamentsApi.getFacets(query)).data,
    placeholderData: (previous) => previous,
  });
}

/** What this viewer's page should open on, and why it might not be able to. */
export function useTournamentScope() {
  return useQuery({
    queryKey: queryKeys.tournamentScope,
    queryFn: async () => (await tournamentsApi.getScope()).data,
  });
}

/** Coach or admin: add an event no feed carries. */
export function useCreateTournament() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: NewTournament) => tournamentsApi.createTournament(data),
    onSuccess: () => {
      // The catalog, the facet counts and — when a player was entered — that
      // player's schedule and next-tournament countdown all just changed.
      qc.invalidateQueries({ queryKey: queryKeys.tournaments });
      qc.invalidateQueries({ queryKey: ["tournamentFacets"] });
      qc.invalidateQueries({ queryKey: queryKeys.playerTournaments });
      qc.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      toastSuccess("toast.tournament.added");
    },
    onError: (e: unknown) => toastError("toast.tournament.addFailed", e),
  });
}

/** The countries the server will accept as a home country. */
export function useCountries() {
  return useQuery({
    queryKey: queryKeys.countries,
    queryFn: async () => (await homeCountryApi.listCountries()).data,
    // A fixed list. Fetching it once per session is enough.
    staleTime: Infinity,
  });
}

/** Where one player competes. */
export function useHomeCountry(playerId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.homeCountry(playerId ?? ""),
    queryFn: async () => (await homeCountryApi.get(playerId!)).data,
    enabled: Boolean(playerId),
  });
}

/** Set or clear it — a player their own, a coach their player's. */
export function useSaveHomeCountry(playerId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (homeCountry: string | null) => homeCountryApi.save(playerId!, homeCountry),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.homeCountry(playerId ?? "") });
      // The tournaments page's default scope is computed from exactly this.
      qc.invalidateQueries({ queryKey: queryKeys.tournamentScope });
      toastSuccess("toast.homeCountry.saved");
    },
    onError: (e: unknown) => toastError("toast.homeCountry.saveFailed", e),
  });
}

export function usePlayerTournaments() {
  return useQuery({
    queryKey: queryKeys.playerTournaments,
    queryFn: async () => (await tournamentsApi.getPlayerTournaments()).data,
  });
}

// Optimistic: a status change on an entry the client already has is a field patch
// on a row that exists — the UI can show it immediately and roll back cleanly.
export function useUpdatePlayerTournament() {
  const qc = useQueryClient();
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<PlayerTournament> }) => tournamentsApi.updatePlayerTournament(id, data),
    onMutate: async ({ id, data }) => {
      await qc.cancelQueries({ queryKey: queryKeys.playerTournaments });
      const previous = qc.getQueryData<PlayerTournament[]>(queryKeys.playerTournaments);
      qc.setQueryData<PlayerTournament[]>(queryKeys.playerTournaments, (old) =>
        old?.map((pt) => (pt.id === id ? { ...pt, ...data } : pt)),
      );
      return { previous };
    },
    onSuccess: () => { toastSuccess("toast.tournament.statusUpdated"); },
    onError: (e: unknown, _vars, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(queryKeys.playerTournaments, ctx.previous);
      toastError("toast.tournament.statusFailed", e);
    },
    onSettled: () => { inv.tournament(); },
  });
}

export function useAddPlayerTournament() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: Omit<PlayerTournament, "id">) => tournamentsApi.addPlayerTournament(data),
    // The confirmation carries the same countdown the card showed — "entries
    // close in 3 days" is the fact a player most needs right after committing.
    onSuccess: (_, vars) => {
      inv.tournament();
      toastSuccess("toast.tournament.addedWithCountdown", {
        name: vars.tournament.name,
        countdown: timeLeft(vars.tournament).label,
      });
    },
    onError: (e: unknown) => toastError("toast.tournament.addFailed", e),
  });
}

export function useRemovePlayerTournament() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (id: string) => tournamentsApi.removePlayerTournament(id),
    onSuccess: () => { inv.tournament(); toastSuccess("toast.tournament.removedFromSchedule"); },
    onError: (e: unknown) => toastError("toast.tournament.removeFailed", e),
  });
}

// ─── Hidden Tournaments ("eliminate from suggestions") ───

export function useHiddenTournaments() {
  return useQuery({
    queryKey: queryKeys.hiddenTournaments,
    queryFn: async () => (await hiddenTournamentsApi.getHidden()).data,
  });
}

// Optimistic: hide/unhide is a per-account boolean filter over a list of ids —
// the cheapest possible thing to apply locally and reverse if the write fails.
export function useHideTournament() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tournamentId: string) => hiddenTournamentsApi.hide(tournamentId),
    onMutate: async (tournamentId) => {
      await qc.cancelQueries({ queryKey: queryKeys.hiddenTournaments });
      const previous = qc.getQueryData<string[]>(queryKeys.hiddenTournaments);
      qc.setQueryData<string[]>(queryKeys.hiddenTournaments, (old) =>
        old ? (old.includes(tournamentId) ? old : [...old, tournamentId]) : [tournamentId],
      );
      return { previous };
    },
    onSuccess: () => { toastSuccess("toast.tournament.hidden"); },
    onError: (e: unknown, _tournamentId, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(queryKeys.hiddenTournaments, ctx.previous);
      toastError("toast.tournament.hideFailed", e);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.hiddenTournaments });
      qc.invalidateQueries({ queryKey: queryKeys.tournaments });
    },
  });
}

export function useUnhideTournament() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tournamentId: string) => hiddenTournamentsApi.unhide(tournamentId),
    onMutate: async (tournamentId) => {
      await qc.cancelQueries({ queryKey: queryKeys.hiddenTournaments });
      const previous = qc.getQueryData<string[]>(queryKeys.hiddenTournaments);
      qc.setQueryData<string[]>(queryKeys.hiddenTournaments, (old) => old?.filter((id) => id !== tournamentId));
      return { previous };
    },
    onSuccess: () => { toastSuccess("toast.tournament.unhidden"); },
    onError: (e: unknown, _tournamentId, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(queryKeys.hiddenTournaments, ctx.previous);
      toastError("toast.tournament.unhideFailed", e);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.hiddenTournaments });
      qc.invalidateQueries({ queryKey: queryKeys.tournaments });
    },
  });
}

// ─── Finance Hooks ───

export function useFinanceEntries(playerId: string) {
  return useQuery({
    queryKey: queryKeys.finance(playerId),
    queryFn: async () => (await financeApi.getEntries(playerId)).data,
    enabled: !!playerId,
  });
}

export function useFinanceSummary(playerId: string, season?: string) {
  return useQuery({
    // The bare key stays `["financeSummary", playerId]` when no season is
    // asked for, so the dashboards' cache entry and the invalidation prefix
    // are unchanged; a season adds a third element.
    queryKey: season ? [...queryKeys.financeSummary(playerId), season] : queryKeys.financeSummary(playerId),
    queryFn: async () => (await financeApi.getSummary(playerId, season)).data,
    enabled: !!playerId,
  });
}

export function useCreateFinanceEntry() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ playerId, data }: { playerId: string; data: FinanceEntryInput }) =>
      financeApi.createEntry(playerId, data),
    onSuccess: (_, vars) => { inv.finance(vars.playerId); toastSuccess("toast.finance.added"); },
    onError: (e: unknown) => toastError("toast.finance.addFailed", e),
  });
}

export function useUpdateFinanceEntry() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; playerId: string; data: Partial<FinanceEntryInput> }) =>
      financeApi.updateEntry(id, data),
    onSuccess: (_, vars) => { inv.finance(vars.playerId); toastSuccess("toast.finance.updated"); },
    onError: (e: unknown) => toastError("toast.finance.updateFailed", e),
  });
}

export function useDeleteFinanceEntry() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id }: { id: string; playerId: string }) => financeApi.deleteEntry(id),
    onSuccess: (_, vars) => { inv.finance(vars.playerId); toastSuccess("toast.finance.removed"); },
    onError: (e: unknown) => toastError("toast.finance.removeFailed", e),
  });
}

export function useFinanceBudget(playerId: string, season?: string) {
  return useQuery({
    queryKey: ["financeBudget", playerId, season ?? ""] as const,
    queryFn: async () => (await financeApi.getBudget(playerId, season)).data,
    enabled: !!playerId,
  });
}

export function useSaveFinanceBudget() {
  const qc = useQueryClient();
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ playerId, data }: { playerId: string; data: FinanceBudgetInput }) => financeApi.saveBudget(playerId, data),
    onSuccess: (_, vars) => {
      inv.finance(vars.playerId);
      qc.invalidateQueries({ queryKey: ["financeBudget", vars.playerId] });
      toastSuccess("toast.finance.budgetSaved");
    },
    onError: (e: unknown) => toastError("toast.finance.budgetFailed", e),
  });
}

export function useFinanceAccess(playerId: string, enabled = true) {
  return useQuery({
    queryKey: ["financeAccess", playerId] as const,
    queryFn: async () => (await financeApi.getAccess(playerId)).data,
    enabled: !!playerId && enabled,
  });
}

export function useSetFinanceAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ playerId, granteeId, level }: { playerId: string; granteeId: string; level: FinanceGrantLevel }) =>
      financeApi.setAccess(playerId, granteeId, level),
    onSuccess: (_, vars) => { qc.invalidateQueries({ queryKey: ["financeAccess", vars.playerId] }); toastSuccess("toast.finance.accessUpdated"); },
    onError: (e: unknown) => toastError("toast.finance.accessFailed", e),
  });
}

export function useRemoveFinanceAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ playerId, granteeId }: { playerId: string; granteeId: string }) => financeApi.removeAccess(playerId, granteeId),
    onSuccess: (_, vars) => { qc.invalidateQueries({ queryKey: ["financeAccess", vars.playerId] }); toastSuccess("toast.finance.accessRemoved"); },
    onError: (e: unknown) => toastError("toast.finance.accessFailed", e),
  });
}

export function useFinanceInsights(playerId: string, window: InsightsWindow = "season", enabled = true) {
  return useQuery({
    queryKey: ["financeInsights", playerId, window] as const,
    queryFn: async () => (await financeApi.getInsights(playerId, window)).data,
    enabled: !!playerId && enabled,
  });
}

// ─── Equipment Hooks ───

export function useEquipment(playerId: string) {
  return useQuery({
    queryKey: queryKeys.equipment(playerId),
    queryFn: async () => (await equipmentApi.getItems(playerId)).data,
    enabled: !!playerId,
  });
}

export function useCreateEquipment() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: (data: Omit<EquipmentItem, "id">) => equipmentApi.createItem(data),
    onSuccess: (_, vars) => { inv.equipment(vars.playerId); toastSuccess("toast.equipment.added"); },
    onError: (e: unknown) => toastError("toast.equipment.addFailed", e),
  });
}

export function useUpdateEquipment() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data, playerId }: { id: string; data: Partial<EquipmentItem>; playerId: string }) =>
      equipmentApi.updateItem(id, data),
    onSuccess: (_, vars) => { inv.equipment(vars.playerId); toastSuccess("toast.equipment.updated"); },
    onError: (e: unknown) => toastError("toast.equipment.updateFailed", e),
  });
}

export function useDeleteEquipment() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, playerId }: { id: string; playerId: string }) => equipmentApi.deleteItem(id),
    onSuccess: (_, vars) => { inv.equipment(vars.playerId); toastSuccess("toast.equipment.removed"); },
    onError: (e: unknown) => toastError("toast.equipment.removeFailed", e),
  });
}

export function useUploadEquipmentPhoto() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, file, onProgress }: { id: string; playerId: string; file: File; onProgress?: (fraction: number) => void }) =>
      equipmentApi.uploadPhoto(id, file, onProgress),
    onSuccess: (_, vars) => { inv.equipment(vars.playerId); toastSuccess("toast.equipment.photoSaved"); },
    onError: (e: unknown) => toastError("toast.equipment.photoFailed", e),
  });
}

export function useRemoveEquipmentPhoto() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id }: { id: string; playerId: string }) => equipmentApi.removePhoto(id),
    onSuccess: (_, vars) => { inv.equipment(vars.playerId); toastSuccess("toast.equipment.photoRemoved"); },
    onError: (e: unknown) => toastError("toast.equipment.photoRemoveFailed", e),
  });
}

// ─── String setup Hooks ───

export function useStringSetups(playerId: string) {
  return useQuery<StringSetup[]>({
    queryKey: queryKeys.stringSetups(playerId),
    queryFn: async () => (await stringSetupsApi.getSetups(playerId)).data,
    enabled: !!playerId,
  });
}

export function useCreateStringSetup() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ playerId, data }: { playerId: string; data: StringSetupCreateInput }) =>
      stringSetupsApi.createSetup(playerId, data),
    onSuccess: (_, vars) => { inv.stringSetups(vars.playerId); inv.equipment(vars.playerId); toastSuccess("toast.stringSetup.added"); },
    onError: (e: unknown) => toastError("toast.stringSetup.addFailed", e),
  });
}

/** Also how a setup is retired: send `retiredAt` + `retiredReason`. */
export function useUpdateStringSetup() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; playerId: string; data: StringSetupUpdateInput }) =>
      stringSetupsApi.updateSetup(id, data),
    onSuccess: (_, vars) => { inv.stringSetups(vars.playerId); toastSuccess("toast.stringSetup.updated"); },
    onError: (e: unknown) => toastError("toast.stringSetup.updateFailed", e),
  });
}

export function useDeleteStringSetup() {
  const inv = useInvalidateRelated();
  return useMutation({
    mutationFn: ({ id }: { id: string; playerId: string }) => stringSetupsApi.deleteSetup(id),
    onSuccess: (_, vars) => { inv.stringSetups(vars.playerId); inv.equipment(vars.playerId); toastSuccess("toast.stringSetup.removed"); },
    onError: (e: unknown) => toastError("toast.stringSetup.removeFailed", e),
  });
}

// ─── Notification Hooks ───

export function useNotifications(userId: string) {
  return useQuery({
    queryKey: queryKeys.notifications(userId),
    queryFn: async () => (await notificationsApi.getNotifications(userId)).data,
    enabled: !!userId,
  });
}

// Optimistic: marking one notification read is a single boolean flip, fired the
// moment the user taps a row — waiting for a round-trip before the badge drops
// is the most visible lag in the app. Every ["notifications", userId] cache is
// patched, then restored verbatim if the write fails.
export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["notifications"] });
      const previous = qc.getQueriesData<Notification[]>({ queryKey: ["notifications"] });
      qc.setQueriesData<Notification[]>({ queryKey: ["notifications"] }, (old) =>
        old?.map((n) => (n.id === id ? { ...n, read: true } : n)),
      );
      return { previous };
    },
    onError: (e: unknown, _id, ctx) => {
      ctx?.previous.forEach(([key, data]) => { qc.setQueryData(key, data); });
      toastError("toast.notification.markReadFailed", e);
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => notificationsApi.markAllRead(userId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); toastSuccess("toast.notification.allRead"); },
    onError: (e: unknown) => toastError("toast.notification.allReadFailed", e),
  });
}

// Archive, restore and delete follow the mark-read shape: the row moves the
// moment the user taps, and every ["notifications", userId] cache is restored
// verbatim if the write fails.
function useOptimisticNotificationChange(
  mutationFn: (id: string) => Promise<unknown>,
  patch: (rows: Notification[], id: string) => Notification[],
  okKey: string,
  failKey: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["notifications"] });
      const previous = qc.getQueriesData<Notification[]>({ queryKey: ["notifications"] });
      qc.setQueriesData<Notification[]>({ queryKey: ["notifications"] }, (old) => (old ? patch(old, id) : old));
      return { previous };
    },
    onSuccess: () => toastSuccess(okKey),
    onError: (e: unknown, _id, ctx) => {
      ctx?.previous.forEach(([key, data]) => { qc.setQueryData(key, data); });
      toastError(failKey, e);
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["notifications"] }); },
  });
}

export function useArchiveNotification() {
  return useOptimisticNotificationChange(
    (id) => notificationsApi.archive(id),
    (rows, id) => rows.map((n) => (n.id === id ? { ...n, archivedAt: new Date().toISOString(), read: true } : n)),
    "toast.notification.archived",
    "toast.notification.archiveFailed",
  );
}

export function useUnarchiveNotification() {
  return useOptimisticNotificationChange(
    (id) => notificationsApi.unarchive(id),
    (rows, id) => rows.map((n) => (n.id === id ? { ...n, archivedAt: undefined } : n)),
    "toast.notification.unarchived",
    "toast.notification.unarchiveFailed",
  );
}

export function useDeleteNotification() {
  return useOptimisticNotificationChange(
    (id) => notificationsApi.remove(id),
    (rows, id) => rows.filter((n) => n.id !== id),
    "toast.notification.deleted",
    "toast.notification.deleteFailed",
  );
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: queryKeys.notificationPrefs,
    queryFn: async () => (await notificationsApi.getPreferences()).data,
  });
}

/** Shared by every in-flight preference save, so a burst of toggles can be counted (see onSettled). */
const NOTIFICATION_PREFS_MUTATION_KEY = ["updateNotificationPrefs"] as const;

// Optimistic: a preference is one boolean on a record the client already
// holds. The switch flips as it is tapped; if the save fails the record is put
// back and a toast says so. No success toast — the switch staying flipped is
// the confirmation, and six toasts for six toggles would be noise.
export function useUpdateNotificationPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: NOTIFICATION_PREFS_MUTATION_KEY,
    mutationFn: (data: Partial<NotificationSettings>) => notificationsApi.updatePreferences(data),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: queryKeys.notificationPrefs });
      const previous = qc.getQueryData<NotificationSettings>(queryKeys.notificationPrefs);
      qc.setQueryData<NotificationSettings>(queryKeys.notificationPrefs, (old) => (old ? { ...old, ...data } : old));
      return { previous };
    },
    onError: (e: unknown, _data, ctx) => {
      if (ctx?.previous !== undefined) qc.setQueryData(queryKeys.notificationPrefs, ctx.previous);
      toastError("toast.notification.preferenceFailed", e);
    },
    // Refetch only when the LAST toggle settles: an early response would carry
    // a record that predates the later taps and flick those switches back
    // until their own responses land (the attendance register does the same).
    onSettled: () => {
      if (qc.isMutating({ mutationKey: NOTIFICATION_PREFS_MUTATION_KEY }) === 1) {
        qc.invalidateQueries({ queryKey: queryKeys.notificationPrefs });
      }
    },
  });
}

// ─── Profile Hooks ───

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (data: Partial<User>) => profileApi.updateProfile(data),
    onSuccess: () => toastSuccess("toast.profile.updated"),
    onError: (e: unknown) => toastError("toast.profile.updateFailed", e),
  });
}

// ── Calendar preferences ────────────────────────────────────────────────────
//
// Which tournament calendars this user has subscribed to. Kept on the account,
// not in the browser: the filters used to be session-only, so a coach re-hid
// 1,458 September events on every visit and again on their phone.

export function useCalendarPreferences() {
  return useQuery({
    queryKey: queryKeys.calendarPrefs,
    queryFn: async () => (await calendarPreferencesApi.get()).data,
    // A subscription changes about twice a year. Refetching it on every window
    // focus is pure noise.
    staleTime: 10 * 60 * 1000,
  });
}

export function useSaveCalendarPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (prefs: { federations: string[]; showOwnEvents?: boolean }) =>
      calendarPreferencesApi.save(prefs),
    // Optimistic: toggling a calendar should redraw immediately. A round trip
    // before the tick appears makes the control feel broken.
    onMutate: async (prefs) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.calendarPrefs });
      const previous = queryClient.getQueryData<CalendarPreferences>(queryKeys.calendarPrefs);
      queryClient.setQueryData<CalendarPreferences>(queryKeys.calendarPrefs, {
        showOwnEvents: previous?.showOwnEvents ?? true,
        ...prefs,
      });
      return { previous };
    },
    onError: (e: unknown, _vars, context) => {
      // Put the old choice back rather than leaving the UI showing a state the
      // server never accepted.
      if (context?.previous) queryClient.setQueryData(queryKeys.calendarPrefs, context.previous);
      toastError("toast.calendarPrefs.saveFailed", e);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.calendarPrefs }),
  });
}
