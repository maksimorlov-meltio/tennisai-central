// Calendar — Professional planning tool with month/week/day views
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { clashIdSet, clashesFor } from "@/lib/calendar/clashes";
import { parseDeepLinkDate, resolveDeepLinkedEvent } from "@/lib/calendar/deepLink";
import { Link, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { useLinkedPlayers } from "@/hooks/api/parent";
import { formatDate as formatDateIntl, getDateFnsLocale, interleave, slot, t as translate, useT } from "@/lib/i18n";

/**
 * Clock time in the reader's own convention — 9:30 AM in English, 9:30 in
 * Spanish. date-fns would need a different pattern per language to do that;
 * Intl already knows.
 */
function formatTime(date: Date): string {
  return formatDateIntl(date, { hour: "numeric", minute: "2-digit" });
}
import { ReadOnlyBanner, ReadOnlyBadge, EmptyState, ErrorState } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/responsive-dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { TeamFilterSelect } from "@/components/TeamFilterSelect";
import { PlayerFilterSelect } from "@/components/PlayerFilterSelect";
import { PlayerDetailDrawer } from "@/components/PlayerDetailDrawer";
import { toast } from "sonner";
import { toastSuccess, toastError, toastInfo } from "@/lib/feedback";
import {
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Dumbbell, Trophy, Swords,
  Plane, Heart, MapPin, Clock, Plus, Pencil, Trash2, User, Users, Filter, StickyNote,
  LayoutGrid, List, Columns, PanelLeftClose, PanelLeftOpen, Repeat, Globe, CheckCircle2,
  RefreshCw, Download,
  AlertTriangle,
} from "lucide-react";
import { MiniMonthCalendar } from "@/components/calendar/MiniMonthCalendar";
import { DayEventsSheet } from "@/components/calendar/DayEventsSheet";
import { AgendaView } from "@/components/calendar/AgendaView";
import { CalendarFiltersSheet } from "@/components/calendar/CalendarFiltersSheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { MultiFilterMenu, SingleFilterMenu, LocationFilterMenu, ReassignDropStrip } from "@/components/calendar/CalendarFilterMenus";
import { CalendarLegendPanel } from "@/components/calendar/CalendarLegend";
import { NextTournamentBanner } from "@/components/calendar/NextTournamentBanner";
import type { CalendarEvent, CalendarEventType, CalendarEventState, ConnectedPlayer, RecurrenceFrequency, RecurrenceEndType, RecurrenceRule, Tournament, TournamentFederation } from "@/types";
import { useCalendarEvents, useCreateCalendarEvent, useUpdateCalendarEvent, useDeleteCalendarEvent, useTeams, useTournaments, useAddPlayerTournament, usePlayerTournaments, useCalendarPreferences, useSaveCalendarPreferences } from "@/hooks/api/queries";
import { queryKeys } from "@/hooks/api/queries";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval,
  isSameMonth, isSameDay, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays,
  parseISO, isWithinInterval, isToday as isDateToday, isBefore, isAfter,
} from "date-fns";
import {
  eventBaseColor, entityColor, EVENT_TYPE_COLOR, CIRCUIT_COLOR, STATE_VISUAL, withAlpha,
} from "@/lib/calendar/colors";
// Every line of the .ics writer lives in @/lib/ics and none of it imports this
// page — src/pages/__tests__/calendarProjection.test.ts imports CalendarPage
// directly, so a cycle here would only surface at test time.
import { buildIcs, periodRange, eventsInRange, icsFileName, downloadTextFile } from "@/lib/ics";

/** Events shown in a month cell before collapsing to "+N more". */
const MONTH_CELL_EVENT_LIMIT = 4;

// Intl option sets, named once so every date on this page reads the same way
// and follows the active locale instead of an English date-fns pattern.
const TIME_ONLY: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
const DATE_TIME: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
const WEEKDAY_DATE: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" };
const FULL_DATE: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" };

/**
 * Events the calendar shows but does not own, identified by an id prefix a
 * real event id cannot produce (cuids contain no dash). `intl-` is a
 * tournament from the public feed; `training-` is a session that belongs to
 * the Trainings page.
 *
 * They cannot be edited, deleted or dragged from here: each of those paths
 * ends in a PATCH/DELETE against an id the calendar API has never heard of,
 * which 404s. Dragging was already offered on international events and failed
 * exactly that way.
 */
export function isProjected(eventId: string) {
  return eventId.startsWith("intl-") || eventId.startsWith("training-");
}

/**
 * Add one skipped date to a repeat rule, for "delete this occurrence only".
 *
 * The server expands a series and drops any date listed in `exceptions`
 * (server/src/calendar/recurrence.ts), so removing one occurrence means saving
 * the rule back with the date added — not deleting anything.
 *
 * Existing exceptions are preserved and duplicates collapsed: the rule is
 * written back whole on every such delete, so dropping the earlier ones would
 * quietly resurrect occurrences the coach had already removed.
 */
export function withRecurrenceException(rule: RecurrenceRule, dateKey: string): RecurrenceRule {
  return { ...rule, exceptions: Array.from(new Set([...(rule.exceptions ?? []), dateKey])) };
}

// Icons and colours only. The label is looked up as `calendar.type.<key>` at
// the point of render — a translated string baked into a module constant would
// freeze to whichever locale happened to be active when this file first ran.
const EVENT_CONFIG: Record<CalendarEventType, { icon: React.ReactNode; dot: string; bg: string }> = {
  training: { icon: <Dumbbell className="h-3.5 w-3.5" />, dot: "bg-foreground", bg: "bg-muted text-foreground dark:text-foreground border-border" },
  tournament: { icon: <Trophy className="h-3.5 w-3.5" />, dot: "bg-primary", bg: "bg-primary/10 text-primary dark:text-primary border-primary/25" },
  match: { icon: <Swords className="h-3.5 w-3.5" />, dot: "bg-primary", bg: "bg-primary/10 text-primary dark:text-primary border-primary/25" },
  travel: { icon: <Plane className="h-3.5 w-3.5" />, dot: "bg-foreground", bg: "bg-muted text-foreground dark:text-foreground border-border" },
  recovery: { icon: <Heart className="h-3.5 w-3.5" />, dot: "bg-foreground", bg: "bg-muted text-foreground dark:text-foreground border-border" },
};

/** The translated name of an event type. */
const eventTypeLabel = (type: CalendarEventType) => translate(`calendar.type.${type}`);
const EVENT_TYPES: CalendarEventType[] = ["training", "tournament", "match", "travel", "recovery"];

const STATE_CONFIG: Record<CalendarEventState, { variant: "default" | "secondary" | "outline" | "destructive" }> = {
  requested: { variant: "outline" },
  tentative: { variant: "secondary" },
  confirmed: { variant: "default" },
  cancelled: { variant: "destructive" },
  completed: { variant: "secondary" },
};

function getEventsForDay(events: CalendarEvent[], day: Date) {
  return events.filter((e) => {
    const start = parseISO(e.startDate);
    const end = parseISO(e.endDate);
    return isWithinInterval(day, { start: new Date(start.toDateString()), end: new Date(end.toDateString()) });
  });
}

function EventChip({ event, onClick, showPlayer, compact, draggable, registered, clash }: { event: CalendarEvent; onClick: () => void; showPlayer?: boolean; compact?: boolean; draggable?: boolean; registered?: boolean; clash?: boolean }) {
  const cfg = EVENT_CONFIG[event.type];
  void cfg;
  const isRecurring = !!event.recurrence || !!event.recurrenceParentId;
  const isIntl = event.id.startsWith("intl-");
  // Colour grading: fill/text by event type (or federation for tagged
  // tournaments), a left accent + dot by player/team, and state via
  // opacity / dashed outline / strike-through.
  const base = eventBaseColor(event.type, event.title);
  const entityId = event.playerId || event.teamId;
  const entity = showPlayer && entityId ? entityColor(entityId) : null;
  const sv = event.state ? STATE_VISUAL[event.state] : null;
  const accent = entity ?? base;
  // In a month cell (~97px wide with the mini calendar open) the "[ITF] " /
  // "[ATP] " prefix consumed the whole chip, leaving "[I…". Drop it in compact
  // mode: the chip's colour already encodes the federation (see the legend),
  // and the full untouched title is still on the `title` tooltip below.
  const displayTitle = compact ? event.title.replace(/^\[[^\]]{1,12}\]\s*/, "") : event.title;
  const canDragThis = Boolean(draggable) && !isProjected(event.id);
  return (
    <button
      draggable={canDragThis}
      onDragStart={(e) => {
        if (!canDragThis) return;
        e.stopPropagation();
        e.dataTransfer.setData("application/calendar-event-id", event.id);
        e.dataTransfer.setData("application/calendar-event-start", event.startDate);
        e.dataTransfer.setData("application/calendar-event-end", event.endDate);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      // Month cells truncate long titles even at full width, so expose the full
      // one on hover rather than leaving the user with "ITF W35 Her…".
      title={event.title}
      style={{
        backgroundColor: withAlpha(base, "1f"),
        borderColor: withAlpha(base, "59"),
        borderLeftColor: accent,
        borderLeftWidth: 3,
        color: base,
        opacity: sv?.opacity,
      }}
      // `active:` gives a dragged chip a slight lift the moment it's grabbed —
      // the drag image is a browser-rendered snapshot, so this is the only
      // feedback that the chip itself is the thing being moved.
      className={`flex min-h-6 w-full items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight transition-[colors,transform,box-shadow] duration-150 hover:bg-accent/40 coarse:min-h-8 ${sv?.dashed ? "border-dashed" : ""} ${compact ? "py-px" : ""} ${draggable ? "cursor-grab active:scale-[1.03] active:cursor-grabbing active:shadow-md motion-reduce:active:scale-100" : ""}`}
    >
      {entity && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entity }} aria-hidden />}
      {/* Month cells are ~78-97px wide; the leading icon costs ~20px of that and
          says nothing the chip's own colour doesn't already (see the legend).
          Week/day chips are roomy, so they keep it. */}
      {!compact && (isIntl ? <Globe className="h-3.5 w-3.5 shrink-0" /> : cfg.icon)}
      <span className={`truncate ${sv?.strike ? "line-through" : ""}`}>{showPlayer && event.playerName ? <>{event.playerName.split(" ")[0]}: {displayTitle}</> : displayTitle}</span>
      {isRecurring && <Repeat className="h-2.5 w-2.5 shrink-0 opacity-60" />}
      {registered && <CheckCircle2 className="h-3 w-3 shrink-0" />}
      {clash && <AlertTriangle className="h-3 w-3 shrink-0" role="img" aria-label={translate("calendar.clash.chipAria")} />}
    </button>
  );
}

function StateBadge({ state }: { state?: CalendarEventState }) {
  const { t } = useT();
  if (!state) return null;
  const cfg = STATE_CONFIG[state];
  return <Badge variant={cfg.variant} className="text-[10px] px-1.5 py-0">{t(`calendar.state.${state}`)}</Badge>;
}



function EventDetailDrawer({ event, open, onOpenChange, onEdit, onDelete, onDeleteSingle, readOnly, hideCoachNotes, deleting, onRegister, registering, alreadyRegistered, clashes }: {
  event: CalendarEvent | null; open: boolean; onOpenChange: (o: boolean) => void;
  onEdit: () => void; onDelete: () => void; onDeleteSingle?: () => void; readOnly?: boolean; hideCoachNotes?: boolean; deleting?: boolean;
  onRegister?: () => void; registering?: boolean; alreadyRegistered?: boolean;
  /** Other events on the same schedule that overlap this one (lib/calendar/clashes). */
  clashes?: CalendarEvent[];
}) {
  const { t, formatDate } = useT();
  const [showRecurringChoice, setShowRecurringChoice] = useState(false);
  if (!event) return null;
  const cfg = EVENT_CONFIG[event.type];
  const start = parseISO(event.startDate);
  const end = parseISO(event.endDate);
  const multiDay = !isSameDay(start, end);
  const isRecurring = !!event.recurrence || !!event.recurrenceParentId;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium" style={{ backgroundColor: withAlpha(eventBaseColor(event.type, event.title), "1f"), borderColor: withAlpha(eventBaseColor(event.type, event.title), "59"), color: eventBaseColor(event.type, event.title) }}>{cfg.icon}{t(`calendar.type.${event.type}`)}</span>
              <StateBadge state={event.state} />
              {isRecurring && <Badge variant="outline" className="gap-1 text-[10px] px-1.5 py-0"><Repeat className="h-3 w-3" />{t("calendar.detail.recurring")}</Badge>}
              {alreadyRegistered && <span className="inline-flex items-center gap-0.5 rounded-full bg-muted border border-border px-1.5 py-0.5 text-[10px] font-medium text-foreground dark:text-foreground"><CheckCircle2 className="h-3 w-3" />{t("calendar.registered")}</span>}
              {readOnly && <ReadOnlyBadge />}
            </SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-5">
            <h3 className="text-lg font-semibold text-foreground">{event.title}</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="h-4 w-4 shrink-0" />
                {multiDay
                  ? <span>{formatDate(start, DATE_TIME)} – {formatDate(end, DATE_TIME)}</span>
                  : <span>{formatDate(start, WEEKDAY_DATE)} · {formatDate(start, TIME_ONLY)} – {formatDate(end, TIME_ONLY)}</span>}
              </div>
              {isRecurring && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Repeat className="h-4 w-4 shrink-0" />
                  <span>
                    {t("calendar.detail.repeats", {
                      frequency: event.recurrence
                        ? t(`calendar.frequency.${event.recurrence.frequency}`)
                        : t("calendar.detail.repeatsInSeries"),
                    })}
                    {event.recurrence?.endType === "count"
                      ? t("calendar.detail.repeatsCount", { count: event.recurrence.count ?? 0 })
                      : event.recurrence?.endType === "until"
                      ? t("calendar.detail.repeatsUntil", { date: formatDate(parseISO(event.recurrence.until!), FULL_DATE) })
                      : ""}
                  </span>
                </div>
              )}
              {event.location && <div className="flex items-center gap-2 text-muted-foreground"><MapPin className="h-4 w-4 shrink-0" />{event.location}</div>}
              {event.playerName && <div className="flex items-center gap-2 text-muted-foreground"><User className="h-4 w-4 shrink-0" />{event.playerName}</div>}
              {clashes && clashes.length > 0 && (
                <div className="rounded-lg border border-border bg-muted p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-foreground dark:text-foreground"><AlertTriangle className="h-3 w-3" />{t("calendar.clash.title")}</div>
                  <ul className="space-y-0.5 text-sm text-foreground dark:text-foreground">
                    {clashes.map((c) => (
                      <li key={c.id}>{c.title} · {formatDate(parseISO(c.startDate), TIME_ONLY)} – {formatDate(parseISO(c.endDate), TIME_ONLY)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {event.description && <p className="text-muted-foreground">{event.description}</p>}
              {!hideCoachNotes && event.coachNotes && (
                <div className="rounded-lg border border-border bg-muted p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-foreground dark:text-foreground"><StickyNote className="h-3 w-3" />{t("calendar.detail.coachNotes")}</div>
                  <p className="text-sm text-foreground dark:text-foreground">{event.coachNotes}</p>
                </div>
              )}
            </div>
            {onRegister && event.id.startsWith("intl-") && !alreadyRegistered && (
              <div className="border-t border-border pt-4">
                <Button size="sm" onClick={onRegister} disabled={registering} className="gap-1.5 w-full">
                  <Trophy className="h-3.5 w-3.5" /> {registering ? t("calendar.detail.registering") : t("calendar.detail.register")}
                </Button>
              </div>
            )}
            {alreadyRegistered && event.id.startsWith("intl-") && (
              <div className="border-t border-border pt-4">
                <div className="flex items-center gap-2 rounded-lg bg-muted border border-border px-3 py-2 text-sm font-medium text-foreground dark:text-foreground">
                  <CheckCircle2 className="h-4 w-4" /> {t("calendar.detail.alreadyRegistered")}
                </div>
              </div>
            )}
            {event.id.startsWith("training-") && (
              <div className="border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  {interleave(t("calendar.detail.managedOnTrainings", { link: slot(0) }), [
                    <Link key="trainings" to="/trainings" className="font-medium text-foreground underline underline-offset-4">
                      {t("calendar.detail.trainingsLink")}
                    </Link>,
                  ])}
                </p>
              </div>
            )}
            {!readOnly && (
              <div className="flex gap-2 border-t border-border pt-4">
                <Button size="sm" variant="outline" onClick={onEdit} className="gap-1.5"><Pencil className="h-3.5 w-3.5" /> {t("calendar.detail.edit")}</Button>
                <Button size="sm" variant="outline" onClick={() => { if (isRecurring) { setShowRecurringChoice(true); } else { onDelete(); } }} disabled={deleting} className="gap-1.5 text-destructive hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /> {deleting ? t("calendar.detail.deleting") : t("calendar.detail.delete")}</Button>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Recurring delete choice dialog */}
      <Dialog open={showRecurringChoice} onOpenChange={setShowRecurringChoice}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>{t("calendar.deleteSeries.title")}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{t("calendar.deleteSeries.body")}</p>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button variant="outline" className="w-full" onClick={() => { setShowRecurringChoice(false); onDeleteSingle?.(); }}>{t("calendar.deleteSeries.single")}</Button>
            <Button variant="destructive" className="w-full" onClick={() => { setShowRecurringChoice(false); onDelete(); }}>{t("calendar.deleteSeries.all")}</Button>
            <Button variant="ghost" className="w-full" onClick={() => setShowRecurringChoice(false)}>{t("common.cancel")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface EventFormData { title: string; type: CalendarEventType; state: CalendarEventState; startDate: string; endDate: string; location: string; description: string; playerId: string; coachNotes: string; recurrenceFrequency: RecurrenceFrequency | "none"; recurrenceEndType: RecurrenceEndType; recurrenceCount: string; recurrenceUntil: string; }

function EventFormDialog({ open, onOpenChange, initial, onSave, playerOptions, saving }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial?: CalendarEvent;
  onSave: (data: EventFormData) => void; playerOptions?: { id: string; name: string }[]; saving?: boolean;
}) {
  const { t } = useT();
  const toLocal = (iso: string) => format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");
  const [form, setForm] = useState<EventFormData>(() =>
    initial ? {
      title: initial.title, type: initial.type, state: initial.state ?? "confirmed", startDate: toLocal(initial.startDate), endDate: toLocal(initial.endDate), location: initial.location ?? "", description: initial.description ?? "", playerId: initial.playerId ?? "", coachNotes: initial.coachNotes ?? "",
      recurrenceFrequency: initial.recurrence?.frequency ?? "none",
      recurrenceEndType: initial.recurrence?.endType ?? "never",
      recurrenceCount: String(initial.recurrence?.count ?? 10),
      recurrenceUntil: initial.recurrence?.until ? format(parseISO(initial.recurrence.until), "yyyy-MM-dd") : "",
    }
    : { title: "", type: "training", state: "confirmed", startDate: "", endDate: "", location: "", description: "", playerId: "", coachNotes: "", recurrenceFrequency: "none", recurrenceEndType: "never", recurrenceCount: "10", recurrenceUntil: "" }
  );
  const update = (field: keyof EventFormData, value: string) => setForm((prev) => ({ ...prev, [field]: value }));
  const valid = form.title.trim() && form.startDate && form.endDate;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{initial ? t("calendar.form.editTitle") : t("calendar.form.newTitle")}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5"><Label>{t("calendar.form.title")}</Label><Input value={form.title} onChange={(e) => update("title", e.target.value)} placeholder={t("calendar.form.titlePlaceholder")} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t("calendar.form.type")}</Label>
              <Select value={form.type} onValueChange={(v) => update("type", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{EVENT_TYPES.map((type) => (<SelectItem key={type} value={type}><span className="flex items-center gap-2">{EVENT_CONFIG[type].icon}{t(`calendar.type.${type}`)}</span></SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("calendar.form.status")}</Label>
              <Select value={form.state} onValueChange={(v) => update("state", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(STATE_CONFIG) as CalendarEventState[]).map((s) => (<SelectItem key={s} value={s}>{t(`calendar.state.${s}`)}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {playerOptions && playerOptions.length > 0 && (
            <div className="space-y-1.5">
              <Label>{t("calendar.form.assign")}</Label>
              <Select value={form.playerId || "__mine__"} onValueChange={(v) => update("playerId", v === "__mine__" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder={t("calendar.form.assignPlaceholder")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__mine__">{t("calendar.form.mySchedule")}</SelectItem>
                  {playerOptions.map((p) => (<SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>{t("calendar.form.start")}</Label><Input type="datetime-local" value={form.startDate} onChange={(e) => update("startDate", e.target.value)} /></div>
            <div className="space-y-1.5"><Label>{t("calendar.form.end")}</Label><Input type="datetime-local" value={form.endDate} onChange={(e) => update("endDate", e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label>{t("calendar.form.location")}</Label><Input value={form.location} onChange={(e) => update("location", e.target.value)} placeholder={t("calendar.form.optional")} /></div>
          <div className="space-y-1.5"><Label>{t("calendar.form.description")}</Label><Input value={form.description} onChange={(e) => update("description", e.target.value)} placeholder={t("calendar.form.optional")} /></div>

          {/* Recurrence section */}
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><Repeat className="h-4 w-4" /> {t("calendar.form.recurrence")}</div>
            <div className="space-y-1.5">
              <Label>{t("calendar.form.frequency")}</Label>
              <Select value={form.recurrenceFrequency} onValueChange={(v) => update("recurrenceFrequency", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("calendar.form.noRepeat")}</SelectItem>
                  <SelectItem value="daily">{t("calendar.frequency.daily")}</SelectItem>
                  <SelectItem value="weekly">{t("calendar.frequency.weekly")}</SelectItem>
                  <SelectItem value="biweekly">{t("calendar.frequency.biweekly")}</SelectItem>
                  <SelectItem value="monthly">{t("calendar.frequency.monthly")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.recurrenceFrequency !== "none" && (
              <>
                <div className="space-y-1.5">
                  <Label>{t("calendar.form.ends")}</Label>
                  <Select value={form.recurrenceEndType} onValueChange={(v) => update("recurrenceEndType", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="never">{t("calendar.form.never")}</SelectItem>
                      <SelectItem value="count">{t("calendar.form.afterCount")}</SelectItem>
                      <SelectItem value="until">{t("calendar.form.onDate")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.recurrenceEndType === "count" && (
                  <div className="space-y-1.5">
                    <Label>{t("calendar.form.occurrences")}</Label>
                    <Input type="number" min="2" max="100" value={form.recurrenceCount} onChange={(e) => update("recurrenceCount", e.target.value)} />
                  </div>
                )}
                {form.recurrenceEndType === "until" && (
                  <div className="space-y-1.5">
                    <Label>{t("calendar.form.endDate")}</Label>
                    <Input type="date" value={form.recurrenceUntil} onChange={(e) => update("recurrenceUntil", e.target.value)} />
                  </div>
                )}
              </>
            )}
          </div>

          {playerOptions && <div className="space-y-1.5"><Label>{t("calendar.form.coachNotes")} <span className="text-muted-foreground">{t("calendar.form.coachNotesPrivate")}</span></Label><Input value={form.coachNotes} onChange={(e) => update("coachNotes", e.target.value)} placeholder={t("calendar.form.coachNotesPlaceholder")} /></div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || saving} onClick={() => { onSave(form); onOpenChange(false); }}>{saving ? t("calendar.form.saving") : initial ? t("calendar.form.save") : t("calendar.form.add")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Month View ───

function MonthlyView({ currentDate, events, onSelectEvent, onDayClick, onOpenDay, showPlayerLabel, onDropEvent, canDrag, registeredIntlIds, clashIds }: {
  currentDate: Date; events: CalendarEvent[]; onSelectEvent: (e: CalendarEvent) => void; onDayClick?: (day: Date) => void;
  /** Opens the full, scrollable list for one day. */
  onOpenDay?: (day: Date, events: CalendarEvent[]) => void; showPlayerLabel?: boolean;
  onDropEvent?: (eventId: string, oldStart: string, oldEnd: string, targetDay: Date) => void; canDrag?: boolean; registeredIntlIds?: Set<string>; clashIds?: Set<string>;
}) {
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: calStart, end: calEnd });
  const today = new Date();
  const [dragOverDay, setDragOverDay] = useState<number | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-border shadow-sm">
      <div className="grid grid-cols-7 border-b border-border bg-muted/40">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="px-2 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-muted-foreground">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, idx) => {
          const dayEvents = getEventsForDay(events, day);
          const isCurrentMonth = isSameMonth(day, currentDate);
          const isToday = isSameDay(day, today);
          const isDragOver = dragOverDay === idx;
          return (
            <div
              key={idx}
              onClick={() => onDayClick?.(day)}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverDay(idx); }}
              onDragLeave={() => setDragOverDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverDay(null);
                const eventId = e.dataTransfer.getData("application/calendar-event-id");
                const oldStart = e.dataTransfer.getData("application/calendar-event-start");
                const oldEnd = e.dataTransfer.getData("application/calendar-event-end");
                if (eventId && onDropEvent) onDropEvent(eventId, oldStart, oldEnd, day);
              }}
              // Taller cells now that the grid has the full content width: four
              // events fit before the overflow line instead of three.
              className={`min-h-[140px] border-b border-r border-border p-1.5 transition-colors ${!isCurrentMonth ? "bg-muted/20" : "bg-card"} ${idx % 7 === 6 ? "border-r-0" : ""} ${onDayClick ? "cursor-pointer hover:bg-accent/10" : ""} ${isToday ? "bg-primary/5 dark:bg-primary/10" : ""} ${isDragOver ? "ring-2 ring-inset ring-primary/50 bg-primary/10" : ""}`}
            >
              <div className={`mb-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${isToday ? "bg-primary text-primary-foreground shadow-sm" : isCurrentMonth ? "text-foreground" : "text-muted-foreground/40"}`}>{format(day, "d")}</div>
              <div className="flex flex-col gap-0.5">
                {dayEvents.slice(0, MONTH_CELL_EVENT_LIMIT).map((e) => (<EventChip key={e.id} event={e} onClick={() => onSelectEvent(e)} showPlayer={showPlayerLabel} compact draggable={canDrag} registered={registeredIntlIds?.has(e.id)} clash={clashIds?.has(e.id)} />))}
                {dayEvents.length > MONTH_CELL_EVENT_LIMIT && (
                  // Was plain text: it told you 181 events were there and gave
                  // you no way to reach them.
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onOpenDay?.(day, dayEvents); }}
                    className="pl-1 text-left text-[10px] font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    +{dayEvents.length - MONTH_CELL_EVENT_LIMIT} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Week View ───

function WeeklyView({ currentDate, events, onSelectEvent, onDayClick, showPlayerLabel, onDropEvent, canDrag, registeredIntlIds, clashIds }: {
  currentDate: Date; events: CalendarEvent[]; onSelectEvent: (e: CalendarEvent) => void; onDayClick?: (day: Date) => void; showPlayerLabel?: boolean;
  onDropEvent?: (eventId: string, oldStart: string, oldEnd: string, targetDay: Date) => void; canDrag?: boolean; registeredIntlIds?: Set<string>; clashIds?: Set<string>;
}) {
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: weekStart, end: weekEnd });
  const today = new Date();
  const [dragOverDay, setDragOverDay] = useState<number | null>(null);

  return (
    <div className="overflow-hidden rounded-xl border border-border shadow-sm">
      <div className="grid grid-cols-7">
        {days.map((day, idx) => {
          const dayEvents = getEventsForDay(events, day);
          const isToday = isSameDay(day, today);
          const isDragOver = dragOverDay === idx;
          return (
            <div
              key={idx}
              onClick={() => onDayClick?.(day)}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverDay(idx); }}
              onDragLeave={() => setDragOverDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverDay(null);
                const eventId = e.dataTransfer.getData("application/calendar-event-id");
                const oldStart = e.dataTransfer.getData("application/calendar-event-start");
                const oldEnd = e.dataTransfer.getData("application/calendar-event-end");
                if (eventId && onDropEvent) onDropEvent(eventId, oldStart, oldEnd, day);
              }}
              className={`min-h-[320px] border-r border-border p-2 ${idx === 6 ? "border-r-0" : ""} bg-card ${onDayClick ? "cursor-pointer hover:bg-accent/10" : ""} ${isToday ? "bg-primary/5 dark:bg-primary/10" : ""} ${isDragOver ? "ring-2 ring-inset ring-primary/50 bg-primary/10" : ""}`}
            >
              <div className="mb-3 text-center">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{format(day, "EEE", { locale: getDateFnsLocale() })}</div>
                <div className={`mx-auto mt-1 flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition-colors ${isToday ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground"}`}>{format(day, "d")}</div>
              </div>
              <div className="flex flex-col gap-1.5">{dayEvents.map((e) => (<EventChip key={e.id} event={e} onClick={() => onSelectEvent(e)} showPlayer={showPlayerLabel} draggable={canDrag} registered={registeredIntlIds?.has(e.id)} clash={clashIds?.has(e.id)} />))}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Day View ───

function DayView({ currentDate, events, onSelectEvent, showPlayerLabel, registeredIntlIds, clashIds }: {
  currentDate: Date; events: CalendarEvent[]; onSelectEvent: (e: CalendarEvent) => void; showPlayerLabel?: boolean; registeredIntlIds?: Set<string>; clashIds?: Set<string>;
}) {
  const dayEvents = getEventsForDay(events, currentDate).sort((a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime());
  const isToday = isDateToday(currentDate);

  return (
    <div className="overflow-hidden rounded-xl border border-border shadow-sm">
      <div className={`border-b border-border px-6 py-4 ${isToday ? "bg-primary/5 dark:bg-primary/10" : "bg-muted/30"}`}>
        <div className="flex items-center gap-3">
          <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold ${isToday ? "bg-primary text-primary-foreground shadow-sm" : "bg-muted text-foreground"}`}>{format(currentDate, "d")}</div>
          <div>
            <div className="text-lg font-semibold text-foreground">{format(currentDate, "EEEE", { locale: getDateFnsLocale() })}</div>
            <div className="text-sm text-muted-foreground">{format(currentDate, "MMMM yyyy", { locale: getDateFnsLocale() })} · {translate("calendar.eventCount", { count: dayEvents.length })}</div>
          </div>
        </div>
      </div>
      <div className="divide-y divide-border">
        {dayEvents.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <CalendarIcon className="mb-2 h-8 w-8 opacity-40" />
            <p className="text-sm font-medium">{translate("calendar.noEvents")}</p>
          </div>
        )}
        {dayEvents.map((event) => {
          const cfg = EVENT_CONFIG[event.type];
          const start = parseISO(event.startDate);
          const end = parseISO(event.endDate);
          return (
            <button key={event.id} onClick={() => onSelectEvent(event)} className="flex w-full items-start gap-4 px-6 py-4 text-left transition-colors hover:bg-accent/10">
              <div className="flex shrink-0 flex-col items-center pt-0.5">
                <span className="text-sm font-semibold text-foreground">{formatTime(start)}</span>
                <div className="mt-1.5 h-8 w-0.5 rounded-full" style={{ backgroundColor: showPlayerLabel && event.playerId ? entityColor(event.playerId) : eventBaseColor(event.type, event.title) }} />
                <span className="mt-1.5 text-[10px] text-muted-foreground">{formatTime(end)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium" style={{ backgroundColor: withAlpha(eventBaseColor(event.type, event.title), "1f"), borderColor: withAlpha(eventBaseColor(event.type, event.title), "59"), color: eventBaseColor(event.type, event.title) }}>{cfg.icon}{eventTypeLabel(event.type)}</span>
                   <StateBadge state={event.state} />
                   {registeredIntlIds?.has(event.id) && <span className="inline-flex items-center gap-0.5 rounded-full bg-muted border border-border px-1.5 py-0.5 text-[10px] font-medium text-foreground dark:text-foreground"><CheckCircle2 className="h-3 w-3" />{translate("calendar.registered")}</span>}
                  {clashIds?.has(event.id) && <span className="inline-flex items-center gap-0.5 rounded-full bg-muted border border-border px-1.5 py-0.5 text-[10px] font-medium text-foreground dark:text-foreground"><AlertTriangle className="h-3 w-3" />{translate("calendar.clash.badge")}</span>}
                </div>
                <h4 className="mt-1 text-sm font-semibold text-foreground">{event.title}</h4>
                {showPlayerLabel && event.playerName && event.playerId && (
                  <p className="mt-0.5 text-xs flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: entityColor(event.playerId) }} />
                    <span className="text-muted-foreground">{event.playerName}</span>
                  </p>
                )}
                {event.location && <p className="mt-0.5 text-xs text-muted-foreground flex items-center gap-1"><MapPin className="h-3 w-3" />{event.location}</p>}
                {event.description && <p className="mt-1 text-xs text-muted-foreground/80 line-clamp-2">{event.description}</p>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Page ───

type ViewMode = "month" | "week" | "day";
/**
 * What is actually rendered.
 *
 * "agenda" is the phone's stand-in for the month and week grids — seven
 * columns at 375px give each day ~50px, which is not enough for a title. It is
 * derived from the view and the viewport rather than stored, so a phone never
 * writes a view a desktop can select: `view` stays "month"/"week"/"day"
 * everywhere, and with it the date arrows, the heading, and every desktop code
 * path below.
 */
type RenderView = ViewMode | "agenda";
const VIEW_ICONS: Record<ViewMode, React.ReactNode> = {
  month: <LayoutGrid className="h-3.5 w-3.5" />,
  week: <Columns className="h-3.5 w-3.5" />,
  day: <List className="h-3.5 w-3.5" />,
};

// ── Tournament circuit filter ──────────────────────────────────────
// Circuits extend the raw federations with an "ITF Junior" split, derived
// from a tournament's category/level (e.g. "ITF Juniors J300", "U18").
type TournamentCircuit = TournamentFederation | "ITF Junior";
const ALL_CIRCUITS: TournamentCircuit[] = ["ITF", "ITF Junior", "WTA", "ATP", "UTR", "USTA"];

function isJuniorTournament(t: Tournament): boolean {
  const hay = `${t.category ?? ""} ${t.level ?? ""} ${t.name ?? ""}`;
  return /junior/i.test(hay) || /\bU\d{1,2}\b/.test(t.level ?? "");
}

/** The circuit chip a tournament belongs to (ITF juniors split out from ITF). */
function circuitOf(t: Tournament): TournamentCircuit | undefined {
  if (!t.federation) return undefined;
  return t.federation === "ITF" && isJuniorTournament(t) ? "ITF Junior" : t.federation;
}

export default function CalendarPage() {
  const { t, formatNumber } = useT();
  const { user } = useAuth();
  const connectedPlayers = useLinkedPlayers();
  const queryClient = useQueryClient();
  const role = user?.role ?? "player";
  const isPlayer = role === "player";
  const isCoach = role === "coach";
  const isObserver = role === "observer";
  const canEdit = isPlayer || isCoach;
  // Phone-sized viewport (< md). Read synchronously on first render so the
  // grid is never painted at 375px, even for one frame.
  const isCompact = useIsMobile();

  const { data: events = [], isLoading, error, refetch } = useCalendarEvents();
  const { data: teams = [] } = useTeams();
  const { data: tournaments = [], refetch: refetchTournaments, isFetching: isRefetchingTournaments } = useTournaments();
  const { data: playerTournaments = [] } = usePlayerTournaments();
  const createMut = useCreateCalendarEvent();
  const updateMut = useUpdateCalendarEvent();
  const deleteMut = useDeleteCalendarEvent();
  const registerMut = useAddPlayerTournament();

  const [view, setView] = useState<ViewMode>("month");
  // Opens on today. This was pinned to 1 March 2026 during development, which
  // shipped — so every coach and player landed five months in the past on an
  // empty month and had to find "Today" before they could see this week.
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [activeFilters, setActiveFilters] = useState<Set<CalendarEventType>>(new Set(EVENT_TYPES));
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | undefined>(undefined);
  // Deep link: /calendar?player=<id> or ?team=<id> arrives already scoped —
  // the player and team action menus point here. Read once, as the initial
  // value; the params stay in the URL so the scoped view can be shared.
  const [searchParams, setSearchParams] = useSearchParams();
  const [playerScope, setPlayerScope] = useState<string>(() => searchParams.get("player") || "all");
  const [teamScope, setTeamScope] = useState<string>(() => searchParams.get("team") || "__all__");
  // An id that turns out not to be one of ours (stale link, other coach's
  // player) would leave an empty calendar with no visible filter to clear.
  // Fall back to "all" once the lists have loaded and proved it unknown.
  useEffect(() => {
    if (playerScope === "all" || playerScope === "mine" || connectedPlayers.length === 0) return;
    if (!connectedPlayers.some((p) => p.id === playerScope)) setPlayerScope("all");
  }, [connectedPlayers, playerScope]);
  useEffect(() => {
    if (teamScope === "__all__" || teams.length === 0) return;
    if (!teams.some((t) => t.id === teamScope)) setTeamScope("__all__");
  }, [teams, teamScope]);
  const [playerDetailOpen, setPlayerDetailOpen] = useState(false);
  const [detailPlayer, setDetailPlayer] = useState<ConnectedPlayer | null>(null);
  // True only between an event chip's dragstart and dragend, which is when the
  // reassign drop targets are worth showing.
  const [isDraggingEvent, setIsDraggingEvent] = useState(false);
  // The mini-calendar column; collapsing it hands its 260px + gap to the grid.
  const [miniOpen, setMiniOpen] = useState(true);
  // Every filter, behind one button — on a phone only. See CalendarFiltersSheet.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Subscribed calendars, from the account. EMPTY IS THE DEFAULT and means
  // "just my sessions" — the old behaviour started with everything on, which
  // buried a coach's week under 1,458 September tournaments on first open.
  const { data: calendarPrefs } = useCalendarPreferences();
  const saveCalendarPrefs = useSaveCalendarPreferences();
  const activeFederations = useMemo(
    () => new Set((calendarPrefs?.federations ?? []) as TournamentCircuit[]),
    [calendarPrefs],
  );
  const toggleFederation = (f: TournamentCircuit) => {
    const next = new Set(activeFederations);
    if (next.has(f)) next.delete(f); else next.add(f);
    saveCalendarPrefs.mutate({ federations: [...next] });
  };
  // Own trainings, matches and events. Saved alongside the subscriptions, so a
  // coach who wants a tournaments-only view keeps it.
  const showOwnEvents = calendarPrefs?.showOwnEvents ?? true;
  // Countries to keep. EMPTY MEANS EVERYWHERE, which is the right default for a
  // filter nobody has opened — the alternative, starting with all 150 ticked,
  // makes "clear the filter" mean "tick 150 boxes".
  const [activeCountries, setActiveCountries] = useState<Set<string>>(new Set());
  const toggleCountry = (c: string) =>
    setActiveCountries((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c); else next.add(c);
      return next;
    });

  const handleRefreshTournaments = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.tournaments });
    const result = await refetchTournaments();
    if (result.data) {
      // Deliberately does NOT subscribe the user to any new circuit it finds.
      // Refreshing the catalog is not a request to start watching four more
      // tours, and silently widening someone's calendar is how it became
      // unreadable in the first place.
      toastSuccess("toast.tournament.refreshed");
    }
  };

  /** Countries in the loaded catalog, with a count each, busiest first. */
  const countryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tournaments) {
      if (!t.country) continue;
      counts.set(t.country, (counts.get(t.country) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([country, count]) => ({ value: country, label: country, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [tournaments]);

  // Convert international tournaments to calendar events
  const internationalEvents: CalendarEvent[] = useMemo(() => {
    return tournaments
      // Hide tournaments whose circuit is filtered off. Tournaments with no
      // federation tagged are always shown so legacy data isn't dropped.
      .filter((t) => {
        const c = circuitOf(t);
        return !c || activeFederations.has(c);
      })
      // Empty set = everywhere, so an untouched filter hides nothing.
      .filter((t) => activeCountries.size === 0 || activeCountries.has(t.country))
      .map((t) => {
        const circuit = circuitOf(t);
        return {
        id: `intl-${t.id}`,
        title: circuit ? `[${circuit}] ${t.name}` : t.name,
        type: "tournament" as CalendarEventType,
        startDate: t.startDate,
        endDate: t.endDate,
        location: `${t.city}, ${t.country}`,
        description: `${t.category} · ${t.level} · ${t.surface} (${t.indoorOutdoor})${t.weatherSummary ? ` · ${t.weatherSummary}` : ""}`,
        state: "confirmed" as CalendarEventState,
        _isInternational: true,
      };
      }) as (CalendarEvent & { _isInternational?: boolean })[];
  }, [tournaments, activeFederations, activeCountries]);

  const registeredIntlIds = useMemo(() => {
    const ids = new Set<string>();
    playerTournaments.forEach(pt => ids.add(`intl-${pt.tournamentId}`));
    return ids;
  }, [playerTournaments]);

  const teamPlayerIds = useMemo(() => {
    if (teamScope === "__all__") return null;
    const team = teams.find((t) => t.id === teamScope);
    return new Set(team?.players.map((p) => p.id) ?? []);
  }, [teamScope, teams]);

  const visiblePlayers = useMemo(() => {
    if (!teamPlayerIds) return connectedPlayers;
    return connectedPlayers.filter((p) => teamPlayerIds.has(p.id));
  }, [connectedPlayers, teamPlayerIds]);

  const scopedEvents = useMemo(() => {
    // What is shown is now decided by two saved facts — which tournament
    // calendars are subscribed to, and whether own sessions are wanted — rather
    // than a "source" dropdown that said the same thing a second way.
    if (!showOwnEvents) return internationalEvents.filter((e) => activeFilters.has(e.type));

    const connectedIds = new Set(connectedPlayers.map((p) => p.id));

    const myEvents = events.filter((e) => {
      if (!activeFilters.has(e.type)) return false;

      if (isPlayer) return !e.playerId || e.playerId === user?.id;

      if (isCoach) {
        const isOwnEvent = !e.playerId && e.createdBy === user?.id;
        const isConnectedPlayerEvent = e.playerId ? connectedIds.has(e.playerId) : false;
        if (!(isOwnEvent || isConnectedPlayerEvent)) return false;
        if (playerScope === "mine") return !e.playerId;
        if (playerScope !== "all" && e.playerId && e.playerId !== playerScope) return false;
        if (teamPlayerIds && e.playerId && !teamPlayerIds.has(e.playerId)) return false;
        return true;
      }

      if (isObserver) {
        if (!e.playerId || !connectedIds.has(e.playerId)) return false;
        return playerScope === "all" || e.playerId === playerScope;
      }
      return true;
    });

    // No subscriptions means own sessions only, which is the default and the
    // whole point of the change.
    if (internationalEvents.length === 0) return myEvents;

    // Merge personal + subscribed tournaments, dropping a tournament the coach
    // has already put on the calendar themselves.
    const personalTournamentTitles = new Set(myEvents.filter((e) => e.type === "tournament").map((e) => e.title));
    const uniqueIntl = internationalEvents.filter((e) => !personalTournamentTitles.has(e.title) && activeFilters.has(e.type));
    return [...myEvents, ...uniqueIntl];
    // `role` and `teamScope` are not read here: the body branches on the
    // `isPlayer`/`isCoach`/`isObserver` booleans derived from `role`, and reads
    // `teamScope` only through the memoised `teamPlayerIds`. Both derivations
    // are already in this list, so nothing recomputes less often.
  }, [events, activeFilters, playerScope, connectedPlayers, user?.id, isPlayer, isCoach, isObserver, teamPlayerIds, showOwnEvents, internationalEvents]);

  // Everything on screen that overlaps something else on the same schedule.
  // Same rule the server applies when it writes the notification message.
  const clashIds = useMemo(() => clashIdSet(scopedEvents, registeredIntlIds), [scopedEvents, registeredIntlIds]);

  const toggleFilter = (type: CalendarEventType) => {
    setActiveFilters((prev) => { const next = new Set(prev); if (next.has(type)) next.delete(type); else next.add(type); return next; });
  };

  const navigate = (dir: 1 | -1) => {
    setCurrentDate((d) => {
      if (view === "month") return dir === 1 ? addMonths(d, 1) : subMonths(d, 1);
      if (view === "week") return dir === 1 ? addWeeks(d, 1) : subWeeks(d, 1);
      return dir === 1 ? addDays(d, 1) : subDays(d, 1);
    });
  };

  const handleSelectEvent = (e: CalendarEvent) => { setSelectedEvent(e); setDrawerOpen(true); };

  // Arriving from a notification: /calendar?date=YYYY-MM-DD&event=<id> lands on
  // that day and, once the events are here, opens that event. The params are
  // then dropped with a replace so moving around the calendar does not re-fire.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current) return;
    const dateParam = searchParams.get("date");
    const eventParam = searchParams.get("event");
    if (!dateParam && !eventParam) return;
    if (eventParam && isLoading) return;

    const day = parseDeepLinkDate(dateParam);
    if (day) { setCurrentDate(day); setView("day"); }
    if (eventParam) {
      const target = resolveDeepLinkedEvent(events, eventParam, dateParam);
      if (target) {
        if (!day) { setCurrentDate(parseISO(target.startDate)); setView("day"); }
        setSelectedEvent(target);
        setDrawerOpen(true);
      }
    }
    deepLinkHandled.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete("date");
    next.delete("event");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, events, isLoading]);

  const handleDayClick = canEdit ? (day: Date) => {
    if (view !== "day") {
      // In month/week view, clicking a day switches to day view
      setCurrentDate(day);
      setView("day");
      return;
    }
    const start = new Date(day); start.setHours(9, 0, 0, 0);
    const end = new Date(day); end.setHours(10, 0, 0, 0);
    setEditingEvent({ id: "", title: "", type: "training", state: "confirmed", startDate: start.toISOString(), endDate: end.toISOString() } as CalendarEvent);
    setFormOpen(true);
  } : (day: Date) => {
    // For observers: just switch to day view
    setCurrentDate(day);
    setView("day");
  };

  const handleDropEvent = useCallback((eventId: string, oldStart: string, oldEnd: string, targetDay: Date) => {
    // The chip for a projected event is not draggable, but a drop can still be
    // synthesised; rescheduling one here would PATCH an id the API cannot resolve.
    if (isProjected(eventId)) return;
    const start = parseISO(oldStart);
    const end = parseISO(oldEnd);
    const dayDiff = targetDay.getTime() - new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    if (dayDiff === 0) return;
    const newStart = new Date(start.getTime() + dayDiff);
    const newEnd = new Date(end.getTime() + dayDiff);
    updateMut.mutate({ id: eventId, data: { startDate: newStart.toISOString(), endDate: newEnd.toISOString() } }, {
      onSuccess: () => toastSuccess("toast.event.rescheduled"),
    });
  }, [updateMut]);

  const [reassignPending, setReassignPending] = useState<{ eventId: string; newPlayerId: string | null } | null>(null);

  const reassignTarget = reassignPending
    ? reassignPending.newPlayerId
      ? connectedPlayers.find((p) => p.id === reassignPending.newPlayerId)
      : null
    : null;
  const reassignEventName = reassignPending
    ? events?.find((e) => e.id === reassignPending.eventId)?.title ?? t("calendar.reassign.thisEvent")
    : "";
  const reassignTargetName = reassignTarget
    ? `${reassignTarget.firstName} ${reassignTarget.lastName}`
    : t("calendar.reassign.yourSchedule");

  const handleReassignToPlayer = useCallback((eventId: string, newPlayerId: string | null) => {
    setReassignPending({ eventId, newPlayerId });
  }, []);

  const confirmReassign = useCallback(() => {
    if (!reassignPending) return;
    const { eventId, newPlayerId } = reassignPending;
    const event = events?.find((e) => e.id === eventId);
    const prevPlayerId = event?.playerId ?? null;
    const prevPlayerName = event?.playerName ?? undefined;
    const player = newPlayerId ? connectedPlayers.find((p) => p.id === newPlayerId) : undefined;
    const playerName = player ? `${player.firstName} ${player.lastName}` : undefined;
    updateMut.mutate({ id: eventId, data: { playerId: newPlayerId ?? undefined, playerName: playerName ?? undefined } }, {
      onSuccess: () => {
        toast.success(player ? t("toast.event.reassigned", { name: playerName ?? "" }) : t("toast.event.movedToOwn"), {
          action: {
            label: t("toast.common.undo"),
            onClick: () => {
              updateMut.mutate({ id: eventId, data: { playerId: prevPlayerId ?? undefined, playerName: prevPlayerName ?? undefined } }, {
                onSuccess: () => toastSuccess("toast.event.reassignUndone"),
              });
            },
          },
        });
      },
    });
    setReassignPending(null);
  }, [reassignPending, updateMut, connectedPlayers, events, t]);

  // The day whose full list is open, with the events it held when opened.
  const [daySheet, setDaySheet] = useState<{ day: Date; events: CalendarEvent[] } | null>(null);
  const openDay = useCallback((day: Date, dayEvents: CalendarEvent[]) => {
    setDaySheet({ day, events: dayEvents });
  }, []);

  const handleAdd = () => { setEditingEvent(undefined); setFormOpen(true); };
  const handleEdit = () => { if (selectedEvent) { setEditingEvent(selectedEvent); setDrawerOpen(false); setFormOpen(true); } };
  const handleDelete = () => {
    if (selectedEvent) {
      const parentId = selectedEvent.recurrenceParentId ?? selectedEvent.id;
      deleteMut.mutate(parentId, { onSuccess: () => { setSelectedEvent(null); setDrawerOpen(false); toastSuccess("toast.event.seriesDeleted"); } });
    }
  };
  // Removing ONE occurrence of a repeating event means recording an exception
  // date on the series itself — the server skips those dates when it expands
  // the recurrence (server/src/calendar/recurrence.ts).
  //
  // This used to write the exception into the browser's mock store and then
  // send an empty PATCH, so against the real API nothing was saved: the toast
  // said the occurrence was removed and it came straight back on the next load.
  const handleDeleteSingle = () => {
    if (!selectedEvent) return;
    const parentId = selectedEvent.recurrenceParentId ?? selectedEvent.id;
    const occDate = format(parseISO(selectedEvent.startDate), "yyyy-MM-dd");

    // The rule lives on the series, not on the occurrence that was clicked.
    const parent = events.find((e) => e.id === parentId) ?? selectedEvent;
    const rule = parent.recurrence;
    if (!rule) {
      toastInfo("toast.event.notRecurring");
      return;
    }
    updateMut.mutate(
      { id: parentId, data: { recurrence: withRecurrenceException(rule, occDate) } },
      {
        onSuccess: () => { setSelectedEvent(null); setDrawerOpen(false); toastSuccess("toast.event.occurrenceRemoved"); },
        onError: (e: unknown) => toastError("toast.event.occurrenceRemoveFailed", e),
      },
    );
  };

  const handleSave = (data: EventFormData) => {
    const player = data.playerId ? connectedPlayers.find((p) => p.id === data.playerId) : undefined;
    const playerName = player ? `${player.firstName} ${player.lastName}` : undefined;

    const recurrence = data.recurrenceFrequency !== "none" ? {
      frequency: data.recurrenceFrequency as RecurrenceFrequency,
      endType: data.recurrenceEndType as RecurrenceEndType,
      ...(data.recurrenceEndType === "count" ? { count: parseInt(data.recurrenceCount, 10) || 10 } : {}),
      ...(data.recurrenceEndType === "until" && data.recurrenceUntil ? { until: new Date(data.recurrenceUntil).toISOString() } : {}),
    } : undefined;

    const payload = {
      title: data.title, type: data.type, state: data.state as CalendarEventState,
      startDate: new Date(data.startDate).toISOString(), endDate: new Date(data.endDate).toISOString(),
      location: data.location || undefined, description: data.description || undefined,
      playerId: data.playerId || undefined, playerName, coachNotes: data.coachNotes || undefined,
      recurrence,
    };

    if (editingEvent && editingEvent.id) {
      updateMut.mutate({ id: editingEvent.id, data: payload });
    } else {
      createMut.mutate({ ...payload, createdBy: user?.id, createdByRole: user?.role });
    }
  };

  const handleViewPlayerDetail = (player: ConnectedPlayer) => {
    setDetailPlayer(player);
    setPlayerDetailOpen(true);
  };

  const dfl = { locale: getDateFnsLocale() };
  const heading = view === "month"
    ? format(currentDate, "MMMM yyyy", dfl)
    : view === "week"
    ? t("calendar.weekOf", {
        start: format(startOfWeek(currentDate, { weekStartsOn: 1 }), "d MMM", dfl),
        end: format(endOfWeek(currentDate, { weekStartsOn: 1 }), "d MMM yyyy", dfl),
      })
    : format(currentDate, "EEEE, d MMMM yyyy", dfl);

  // Month and week become the agenda list on a phone; day already is a list.
  const renderView: RenderView = isCompact && view !== "day" ? "agenda" : view;

  /** The same date, short enough for a 375px toolbar. Phone branch only. */
  const compactHeading = view === "month"
    ? format(currentDate, "MMMM yyyy", dfl)
    : view === "week"
    ? `${format(startOfWeek(currentDate, { weekStartsOn: 1 }), "d MMM", dfl)} – ${format(endOfWeek(currentDate, { weekStartsOn: 1 }), "d MMM", dfl)}`
    : format(currentDate, "EEE d MMM yyyy", dfl);

  /** Filters differing from their default, for the count on the Filters button. */
  const activeFilterCount =
    (activeFilters.size === EVENT_TYPES.length ? 0 : 1) +
    (activeCountries.size > 0 ? 1 : 0) +
    (playerScope === "all" ? 0 : 1) +
    (teamScope === "__all__" ? 0 : 1);

  const showPlayerLabels = (isCoach || (isObserver && connectedPlayers.length > 1)) && playerScope === "all";
  const playerOptions = isCoach ? connectedPlayers.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}` })) : undefined;

  // Event summary counts
  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    EVENT_TYPES.forEach((t) => { counts[t] = scopedEvents.filter((e) => e.type === t).length; });
    return counts;
  }, [scopedEvents]);

  /**
   * How many events each federation would contribute, whether or not it is
   * currently subscribed.
   *
   * Counted from the whole catalog rather than from what is on screen: the
   * number has to answer "what would I get if I turned this on", and a count
   * that read 0 for everything unsubscribed would be useless.
   */
  const circuitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of tournaments) {
      const c = circuitOf(t);
      if (c) counts[c] = (counts[c] ?? 0) + 1;
    }
    return counts;
  }, [tournaments]);

  // ── Export (.ics) ────────────────────────────────────────────────────────
  // Scoped to the period on screen, not to the whole filtered list. With the
  // ITF and UTR calendars subscribed `scopedEvents` runs to thousands of
  // tournaments across the season; a coach asked for next month's schedule and
  // must not accidentally send a parent all of it. `view` (not `renderView`)
  // is the range, so the phone's agenda exports the month or week its arrows
  // are stepping.
  const exportRange = useMemo(() => periodRange(view, currentDate), [view, currentDate]);
  const exportEvents = useMemo(() => eventsInRange(scopedEvents, exportRange), [scopedEvents, exportRange]);
  // The button below sm is icon-only, so the scope has to live somewhere a
  // screen reader and a hover both reach.
  const exportDescription = t("calendar.exportDescription", { count: exportEvents.length, period: heading });

  const handleExportIcs = () => {
    if (exportEvents.length === 0) return;
    const ics = buildIcs(exportEvents, {
      calendarName: `TennisAI — ${heading}`,
      // Mirrors the on-screen chips: a coach looking at every player gets the
      // names in the file too, otherwise six "Morning drill" entries land in
      // the parent's calendar indistinguishable from one another.
      includePlayerName: showPlayerLabels,
    });
    downloadTextFile(icsFileName(view, currentDate), ics);
    // Names what actually left the app, so a wrong scope is caught here rather
    // than in somebody's inbox.
    toastSuccess("toast.event.exported", { count: exportEvents.length, heading });
  };

  if (isLoading) return <PageSkeleton variant="calendar" />;
  if (error) return <ErrorState error={error} message={t("states.load.calendar")} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-5">
      {/* Header */}
      {/* Base is now a row rather than a stack, and the strapline is hidden,
          below `sm` only: on a phone those two cost ~90px above a calendar the
          whole complaint was about having to scroll to reach. Everything from
          `sm` up is exactly as it was. */}
      <div className="flex flex-row items-center justify-between gap-4 sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{t("calendar.title")}</h1>
            {isObserver && <ReadOnlyBadge />}
          </div>
          <p className="hidden text-sm text-muted-foreground sm:block">
            {isPlayer ? t("calendar.subtitle.player") : isCoach ? t("calendar.subtitle.coach") : isObserver ? t("calendar.subtitle.observer") : t("calendar.subtitle.admin")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Summary chips */}
          <div className="hidden items-center gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground md:flex">
            <span className="font-semibold text-foreground">{formatNumber(scopedEvents.length)}</span> {t("calendar.eventsSuffix")}
          </div>
          {/* Export. The label names the scope rather than saying "Export",
              because the one thing that must not happen is a coach believing
              they sent next month and having sent the whole season.
              No h-* override: `size="sm"` already carries coarse:min-h-11.
              coarse:min-w-11 is added by hand because only `size="icon"`
              carries a min-width, and below sm this button is icon-only — 42px
              wide without it. */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportIcs}
            disabled={exportEvents.length === 0}
            title={exportDescription}
            aria-label={exportDescription}
            className="gap-1.5 coarse:min-w-11"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">{t(`calendar.exportView.${view}`)}</span>
          </Button>
          {canEdit && <Button size="sm" onClick={handleAdd} className="gap-1.5 shadow-sm"><Plus className="h-4 w-4" />{t("calendar.addEvent")}</Button>}
        </div>
      </div>

      {isObserver && <ReadOnlyBanner />}

      {/* A parent of two chooses whose calendar is on screen. */}
      {isObserver && connectedPlayers.length > 1 && (
        <div role="group" aria-label={t("parent.picker")} className="flex flex-wrap gap-2">
          {[{ id: "all", label: t("calendar.scope.allPlayers") }, ...connectedPlayers.map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}` }))].map((c) => (
            <Button key={c.id} size="sm" variant={playerScope === c.id ? "default" : "outline"} aria-pressed={playerScope === c.id} onClick={() => setPlayerScope(c.id)}>
              {c.label}
            </Button>
          ))}
        </div>
      )}

      {/* The next tournament on the schedule, counted down. Follows the player
          filter, so a coach scoped to one player sees that player's event.
          Renders nothing when there is none. */}
      <NextTournamentBanner
        entries={playerTournaments}
        scope={isCoach || isObserver ? playerScope : "all"}
        viewerId={user?.id}
        showPlayerName={(isCoach || (isObserver && connectedPlayers.length > 1)) && playerScope === "all"}
        teamPlayerIds={isCoach ? teamPlayerIds : null}
      />

      {/* ── Toolbar, phone ──────────────────────────────────────────────────
          The desktop run of dropdowns wrapped to three rows here, and with the
          player legend below it the grid began ~450px down a 812px screen. Two
          fixed rows instead — view + Filters, then the date stepper — and
          every filter moves into the sheet, which is also the only place the
          tournament-calendar subscriptions have ever been reachable on a
          phone. */}
      {isCompact ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Tabs
              value={renderView === "day" ? "day" : "agenda"}
              onValueChange={(v) => setView(v === "day" ? "day" : "month")}
            >
              {/* No height overrides here, unlike the desktop row's h-8/h-6:
                  the shared controls now grow themselves on a coarse pointer
                  (`coarse:min-h-11`), and a fixed 28px trigger inside a 36px
                  list would just overflow it on the one device this branch is
                  for. */}
              <TabsList>
                <TabsTrigger value="agenda" className="gap-1.5 px-3 text-xs"><List className="h-3.5 w-3.5" />{t("calendar.view.agenda")}</TabsTrigger>
                <TabsTrigger value="day" className="gap-1.5 px-3 text-xs"><CalendarIcon className="h-3.5 w-3.5" />{t("calendar.view.day")}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto gap-1.5 text-xs"
              onClick={() => setFiltersOpen(true)}
            >
              <Filter className="h-3.5 w-3.5" />
              {t("calendar.filters")}
              {activeFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="shrink-0" aria-label={t("calendar.previousView", { view: t(`calendar.view.${view}`) })} onClick={() => navigate(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            {/* The full heading ("Friday, September 4, 2026") truncates in the
                ~180px left between the two arrows and Today, so the phone gets
                a shorter one rather than an ellipsis. */}
            <span className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-foreground">{compactHeading}</span>
            <Button variant="outline" size="icon" className="shrink-0" aria-label={t("calendar.nextView", { view: t(`calendar.view.${view}`) })} onClick={() => navigate(1)}><ChevronRight className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" className="shrink-0 text-xs text-muted-foreground" onClick={() => setCurrentDate(new Date())}>{t("calendar.today")}</Button>
          </div>
        </div>
      ) : (
      /* ── Single toolbar row ──────────────────────────────────────────────
          One left-aligned run: view tabs, date nav, then every filter as a
          dropdown. This replaced four stacked chip rows (source, federation,
          coach scope, event types) that between them pushed the grid ~100px
          down the page. The filters were briefly right-aligned; keeping the
          whole run on the left holds the controls together and matches
          reading order. */
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setView(v as ViewMode)}>
            {/* Same 40px strip as Trainings and Tournaments. This row used to
                override it to 32/24px, which made the calendar the one screen
                with its own control height. */}
            <TabsList>
              {(["month", "week", "day"] as ViewMode[]).map((v) => (
                <TabsTrigger key={v} value={v} className="gap-1.5 px-3 capitalize">{VIEW_ICONS[v]}{t(`calendar.view.${v}`)}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" aria-label={t("calendar.previousView", { view: t(`calendar.view.${view}`) })} onClick={() => navigate(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-[150px] text-center text-sm font-semibold text-foreground">{heading}</span>
            <Button variant="outline" size="icon" className="h-8 w-8" aria-label={t("calendar.nextView", { view: t(`calendar.view.${view}`) })} onClick={() => navigate(1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground hover:text-foreground" onClick={() => setCurrentDate(new Date())}>{t("calendar.today")}</Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* "Source" (all / mine / international) used to live here and said the
              same thing twice: "mine" is every federation off, "international"
              is own-events off. The subscription list beside the mini-calendar
              is now the single expression of it. */}

          {activeFederations.size > 0 && countryOptions.length > 0 && (
            <LocationFilterMenu
              icon={<MapPin className="h-3.5 w-3.5" />}
              options={countryOptions}
              selected={activeCountries}
              onToggle={toggleCountry}
              onSelectNone={() => setActiveCountries(new Set())}
            />
          )}

          <MultiFilterMenu
            label={t("calendar.types.label")}
            icon={<Filter className="h-3.5 w-3.5" />}
            options={EVENT_TYPES.map((type) => ({ value: type, label: t(`calendar.type.${type}`), color: EVENT_TYPE_COLOR[type] }))}
            selected={activeFilters as Set<string>}
            onToggle={(v) => toggleFilter(v as CalendarEventType)}
            onSelectAll={() => setActiveFilters(new Set(EVENT_TYPES))}
            onSelectNone={() => setActiveFilters(new Set())}
          />

          {isCoach && connectedPlayers.length > 0 && (
            <>
              <SingleFilterMenu
                label={t("calendar.scope.label")}
                icon={<Users className="h-3.5 w-3.5" />}
                value={playerScope}
                defaultValue="all"
                onChange={setPlayerScope}
                groups={visiblePlayers.length > 0 ? { [visiblePlayers[0].id]: t("calendar.scope.playersGroup") } : undefined}
                options={[
                  { value: "all", label: t("calendar.scope.allPlayers"), icon: <Users className="h-3.5 w-3.5" /> },
                  { value: "mine", label: t("calendar.scope.mySchedule"), icon: <User className="h-3.5 w-3.5" /> },
                  ...visiblePlayers.map((p) => ({
                    value: p.id,
                    label: `${p.firstName} ${p.lastName}`,
                    color: entityColor(p.id),
                  })),
                ]}
              />
              <TeamFilterSelect teams={teams} value={teamScope} onValueChange={(v) => { setTeamScope(v); setPlayerScope("all"); }} className="h-8 w-[130px] text-xs" />
            </>
          )}

          {activeFederations.size > 0 && (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleRefreshTournaments}
              disabled={isRefetchingTournaments}
              title={t("calendar.refreshTournaments")}
              aria-label={t("calendar.refreshTournaments")}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefetchingTournaments ? "animate-spin" : ""}`} />
            </Button>
          )}
        </div>
      </div>
      )}

      {/* Reassign drop targets — only while an event is mid-drag. Replaces the
          permanent player chips, which doubled as drop targets before scope
          became a dropdown. */}
      {isDraggingEvent && isCoach && visiblePlayers.length > 0 && (
        <ReassignDropStrip
          targets={[
            { id: null, label: t("calendar.reassign.mySchedule") },
            ...visiblePlayers.map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}`, color: entityColor(p.id) })),
          ]}
          onAssign={handleReassignToPlayer}
        />
      )}

      {/* The colour key wrapped to two rows on a phone for the sake of six
          names. It moves into the Filters sheet there; unchanged on desktop. */}
      {showPlayerLabels && !isCompact && connectedPlayers.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[11px] font-medium text-muted-foreground">{t("calendar.playersLegend")}</span>
          {connectedPlayers.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entityColor(p.id) }} />
              {p.firstName} {p.lastName}
            </span>
          ))}
        </div>
      )}

      {/* Calendar body: mini-calendar column + grid.
          dragstart/dragend bubble from the event chips, so the reassign drop
          strip can be revealed without threading callbacks through all three
          view components. */}
      <div
        className="flex gap-5"
        onDragStart={(e) => {
          if ((e.target as HTMLElement)?.getAttribute?.("draggable") === "true") setIsDraggingEvent(true);
        }}
        onDragEnd={() => setIsDraggingEvent(false)}
        onDrop={() => setIsDraggingEvent(false)}
      >
        {/* Side column. Collapses to a single button so the grid can still take
            the full width on demand — the reason this was worth keeping on the
            page rather than moving into the app sidebar, where a full nav left
            it only ~79px of height. */}
        <div className="hidden lg:flex lg:shrink-0">
          {miniOpen ? (
            <div className="relative w-[260px] space-y-4">
              <button
                onClick={() => setMiniOpen(false)}
                className="absolute -right-3 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
                title={t("calendar.hideMini")}
                aria-label={t("calendar.hideMini")}
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
              <MiniMonthCalendar
                currentDate={currentDate}
                events={scopedEvents}
                onSelectDate={(day) => { setCurrentDate(day); setView("day"); }}
                onMonthChange={setCurrentDate}
              />
              <CalendarLegendPanel
                typeItems={EVENT_TYPES.map((type) => ({ label: t(`calendar.type.${type}`), color: EVENT_TYPE_COLOR[type], count: eventCounts[type] ?? 0 }))}
                circuitItems={ALL_CIRCUITS.map((f) => ({
                  label: f,
                  color: CIRCUIT_COLOR[f],
                  count: circuitCounts[f] ?? 0,
                  on: activeFederations.has(f),
                }))}
                onToggleCircuit={(label) => toggleFederation(label as TournamentCircuit)}
                savingCircuits={saveCalendarPrefs.isPending}
              />
            </div>
          ) : (
            <button
              onClick={() => setMiniOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground"
              title={t("calendar.showMini")}
              aria-label={t("calendar.showMini")}
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {scopedEvents.length === 0 && renderView !== "day" && (
            events.length === 0 ? (
              // First run: nothing on the calendar at all (not a filter result).
              // Each role's next step is where its events come from.
              <EmptyState
                icon={<CalendarIcon className="h-6 w-6 text-muted-foreground" />}
                title={t("empty.calendar.title")}
                description={isCoach ? t("empty.calendar.coach.description") : isObserver ? t("empty.calendar.observer.description") : t("empty.calendar.player.description")}
                action={
                  isCoach ? (
                    <Button asChild className="gap-1.5"><Link to="/trainings">{t("empty.calendar.coach.action")}</Link></Button>
                  ) : isObserver ? (
                    connectedPlayers.length === 0 ? <Button asChild className="gap-1.5"><Link to="/connections">{t("empty.calendar.observer.action")}</Link></Button> : undefined
                  ) : (
                    <Button asChild className="gap-1.5"><Link to="/tournaments">{t("empty.calendar.player.action")}</Link></Button>
                  )
                }
              />
            ) : (
              <EmptyState icon={<CalendarIcon className="h-6 w-6 text-muted-foreground" />} title={t("empty.calendar.filtered.title")} description={t("empty.calendar.filtered.description")} />
            )
          )}

          {/* The phone's month/week. `range` follows `view`, so the arrows and
              the heading above keep stepping whatever the user was on. */}
          {renderView === "agenda" && scopedEvents.length > 0 && (
            <AgendaView
              currentDate={currentDate}
              range={view === "week" ? "week" : "month"}
              events={scopedEvents}
              onSelectEvent={handleSelectEvent}
              onOpenDay={openDay}
              onDayClick={handleDayClick}
              showPlayerLabel={showPlayerLabels}
              registeredIntlIds={registeredIntlIds}
            />
          )}

          {renderView === "month" && scopedEvents.length > 0 && <MonthlyView currentDate={currentDate} events={scopedEvents} onSelectEvent={handleSelectEvent} onDayClick={handleDayClick} onOpenDay={openDay} showPlayerLabel={showPlayerLabels} onDropEvent={canEdit ? handleDropEvent : undefined} canDrag={canEdit} registeredIntlIds={registeredIntlIds} clashIds={clashIds} />}
          {renderView === "week" && scopedEvents.length > 0 && <WeeklyView currentDate={currentDate} events={scopedEvents} onSelectEvent={handleSelectEvent} onDayClick={handleDayClick} showPlayerLabel={showPlayerLabels} onDropEvent={canEdit ? handleDropEvent : undefined} canDrag={canEdit} registeredIntlIds={registeredIntlIds} clashIds={clashIds} />}
          {renderView === "day" && <DayView currentDate={currentDate} events={scopedEvents} onSelectEvent={handleSelectEvent} showPlayerLabel={showPlayerLabels} registeredIntlIds={registeredIntlIds} clashIds={clashIds} />}
        </div>
      </div>

      {/* Drawers & dialogs */}
      {/* Phone only — on desktop these same controls are the toolbar run and
          the mini-calendar column, so mounting it there would duplicate them. */}
      {isCompact && (
        <CalendarFiltersSheet
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          typeOptions={EVENT_TYPES.map((type) => ({ value: type, label: t(`calendar.type.${type}`), color: EVENT_TYPE_COLOR[type], count: eventCounts[type] ?? 0 }))}
          activeTypes={activeFilters as Set<string>}
          onToggleType={(v) => toggleFilter(v as CalendarEventType)}
          onAllTypes={() => setActiveFilters(new Set(EVENT_TYPES))}
          onNoTypes={() => setActiveFilters(new Set())}
          circuitOptions={ALL_CIRCUITS.map((f) => ({ value: f, label: f, color: CIRCUIT_COLOR[f], count: circuitCounts[f] ?? 0 }))}
          activeCircuits={activeFederations as Set<string>}
          onToggleCircuit={(v) => toggleFederation(v as TournamentCircuit)}
          savingCircuits={saveCalendarPrefs.isPending}
          countryOptions={countryOptions}
          activeCountries={activeCountries}
          onToggleCountry={toggleCountry}
          onClearCountries={() => setActiveCountries(new Set())}
          scopeOptions={isCoach && connectedPlayers.length > 0 ? [
            { value: "all", label: t("calendar.scope.allPlayers") },
            { value: "mine", label: t("calendar.scope.mySchedule") },
            ...visiblePlayers.map((p) => ({ value: p.id, label: `${p.firstName} ${p.lastName}`, color: entityColor(p.id) })),
          ] : undefined}
          scopeValue={playerScope}
          onScopeChange={isCoach ? setPlayerScope : undefined}
          teamOptions={isCoach && teams.length > 0 ? [
            { value: "__all__", label: t("calendar.scope.allTeams") },
            ...teams.map((team) => ({ value: team.id, label: team.name })),
          ] : undefined}
          teamValue={teamScope}
          onTeamChange={isCoach ? (v) => { setTeamScope(v); setPlayerScope("all"); } : undefined}
          playerLegend={showPlayerLabels ? connectedPlayers.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`, color: entityColor(p.id) })) : undefined}
          onRefreshTournaments={handleRefreshTournaments}
          refreshing={isRefetchingTournaments}
        />
      )}

      <DayEventsSheet
        day={daySheet?.day ?? null}
        events={daySheet?.events ?? []}
        open={!!daySheet}
        onOpenChange={(o) => { if (!o) setDaySheet(null); }}
        registeredIds={registeredIntlIds}
        clashIds={clashIds}
        onSelectEvent={(e) => { setDaySheet(null); handleSelectEvent(e); }}
      />

      <EventDetailDrawer event={selectedEvent} open={drawerOpen} clashes={selectedEvent ? clashesFor(scopedEvents, selectedEvent, registeredIntlIds) : undefined} onOpenChange={(o) => { setDrawerOpen(o); if (!o) setSelectedEvent(null); }} onEdit={handleEdit} onDelete={handleDelete} onDeleteSingle={handleDeleteSingle} readOnly={isObserver || (selectedEvent ? isProjected(selectedEvent.id) : false)} hideCoachNotes={isObserver} deleting={deleteMut.isPending} registering={registerMut.isPending} alreadyRegistered={selectedEvent ? registeredIntlIds.has(selectedEvent.id) : false} onRegister={selectedEvent?.id.startsWith("intl-") && isPlayer ? () => {
        const tournamentId = selectedEvent!.id.replace("intl-", "");
        const tournament = tournaments.find(t => t.id === tournamentId);
        if (!tournament) return;
        const alreadyRegistered = playerTournaments.some(pt => pt.tournamentId === tournamentId);
        if (alreadyRegistered) { toastInfo("toast.tournament.alreadyRegistered"); return; }
        registerMut.mutate({ tournamentId, tournament, playerId: user!.id, playerName: `${user!.firstName} ${user!.lastName}`, status: "registered" }, { onSuccess: () => { setDrawerOpen(false); setSelectedEvent(null); } });
      } : undefined} />
      <EventFormDialog key={editingEvent?.id ?? "new"} open={formOpen} onOpenChange={setFormOpen} initial={editingEvent} onSave={handleSave} playerOptions={playerOptions} saving={createMut.isPending || updateMut.isPending} />
      <PlayerDetailDrawer player={detailPlayer} open={playerDetailOpen} onOpenChange={setPlayerDetailOpen} readOnly={isObserver} />

      <AlertDialog open={!!reassignPending} onOpenChange={(open) => { if (!open) setReassignPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("calendar.reassign.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {interleave(t("calendar.reassign.body", { event: slot(0), target: slot(1) }), [
                <span key="event" className="font-semibold">“{reassignEventName}”</span>,
                <span key="target" className="font-semibold">{reassignTargetName}</span>,
              ])}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmReassign}>{t("calendar.reassign.confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
