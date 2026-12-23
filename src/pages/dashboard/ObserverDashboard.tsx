import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { StatCard } from "@/components/dashboard/StatCard";
import { GetStartedCard } from "@/components/dashboard/GetStartedCard";
import { observerItems } from "@/components/dashboard/firstRunItems";
import { IncomingRequestsCard } from "@/components/dashboard/IncomingRequestsCard";
import { statCardClass, statLinkClass } from "@/components/dashboard/statLinkStyles";
import { StatusBadge, ReadOnlyBadge, ReadOnlyBanner, EmptyState, ErrorState } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import {
  Users,
  Calendar,
  Trophy,
  Wallet,
  Bell,
  ArrowRight,
  Clock,
} from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { useConnections } from "@/store/ConnectionStore";
import { useParentChildren } from "@/hooks/api/parent";
import { useCalendarEvents, usePlayerTournaments, useNotifications } from "@/hooks/api/queries";
import { inInbox, internalPath } from "@/lib/notifications";
import { isBefore } from "date-fns";
import { useT, formatDate as formatDateIntl } from "@/lib/i18n";

function formatDate(iso: string) {
  return formatDateIntl(iso, { month: "short", day: "numeric" });
}

function formatDateRange(start: string, end: string) {
  return `${formatDate(start)} – ${formatDate(end)}`;
}

const eventTypeColor: Record<string, string> = {
  training: "bg-foreground",
  tournament: "bg-primary",
  match: "bg-primary",
  travel: "bg-foreground",
  recovery: "bg-muted-foreground",
};

export default function ObserverDashboard() {
  const { t } = useT();
  const { user } = useAuth();
  const { connectedPlayers, requests } = useConnections();

  const pendingRequests = requests.filter(
    (r) => r.status === "pending" && r.fromUserId === user?.id
  );
  const { data: calendarEvents = [], isLoading: loadingEvents, error: errorEvents, refetch: refetchEvents } = useCalendarEvents();
  const { data: playerTournaments = [], isLoading: loadingPT, error: errorPT, refetch: refetchPT } = usePlayerTournaments();
  const { data: notifications = [], isLoading: loadingNotif, error: errorNotif, refetch: refetchNotif } = useNotifications(user?.id ?? "");

  const { data: children = [], isLoading: loadingChildren, error: errorChildren, refetch: refetchChildren } = useParentChildren();
  // Connected, but not (yet) theirs to read: say so instead of showing nothing.
  const notReadable = connectedPlayers.filter((p) => !children.some((c) => c.id === p.id));

  const isLoading = loadingEvents || loadingPT || loadingNotif || loadingChildren;
  const hasError = errorEvents || errorPT || errorNotif || errorChildren;
  // One "Try again" re-asks every failed query; a full reload would also throw away the cache.
  const retryAll = () => { void refetchEvents(); void refetchPT(); void refetchNotif(); void refetchChildren(); };

  const now = new Date();
  const upcomingEvents = [...calendarEvents]
    .filter((e) => !isBefore(new Date(e.startDate), now))
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
    .slice(0, 4);
  // Archived notifications are filed away: not in this list, not in the count.
  const inbox = notifications.filter(inInbox);
  const unreadNotifications = inbox.filter((n) => !n.read);

  if (isLoading) return <PageSkeleton variant="dashboard" />;
  if (hasError) return <ErrorState error={hasError} message={t("states.load.dashboard")} onRetry={retryAll} />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              {t("dashboard.observer.header.title", { name: user?.firstName ?? "" })}
            </h1>
            <p className="text-muted-foreground">{t("dashboard.observer.header.subtitle")}</p>
          </div>
          <ReadOnlyBadge />
        </div>
      </div>

      <ReadOnlyBanner />

      {/*
        A player may send a request to a parent (see ALLOWED_CONNECTIONS in
        src/mock/directory.ts), so this inbox is real for an observer too. It
        renders nothing when empty. Approving a request addressed to you is an
        account action, not an edit of a player's data — read-only still holds.
      */}
      <IncomingRequestsCard />

      {/* First-run checklist — both steps tick from data this page loaded. */}
      <GetStartedCard
        storageKey={`observer:${user?.id ?? ""}`}
        items={observerItems(t, { linkedPlayerCount: children.length, eventCount: calendarEvents.length })}
      />

      {/* Top stats — every figure links to the page that owns it. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/connections" className={statLinkClass}>
          <StatCard
            label={t("dashboard.observer.stats.connectedPlayers")}
            value={children.length}
            icon={<Users className="h-4 w-4" />}
            className={statCardClass}
          />
        </Link>
        <Link to="/connections" className={statLinkClass}>
          <StatCard
            label={t("dashboard.observer.stats.pendingRequests")}
            value={pendingRequests.length}
            icon={<Users className="h-4 w-4" />}
            className={statCardClass}
          />
        </Link>
        <Link to="/calendar" className={statLinkClass}>
          <StatCard
            label={t("dashboard.common.upcomingEvents")}
            value={upcomingEvents.length}
            icon={<Calendar className="h-4 w-4" />}
            className={statCardClass}
          />
        </Link>
        <Link to="/notifications" className={statLinkClass}>
          <StatCard
            label={t("dashboard.common.unreadNotifications")}
            value={unreadNotifications.length}
            icon={<Bell className="h-4 w-4" />}
            className={statCardClass}
          />
        </Link>
      </div>

      {/* Children — each opens the child's own page. */}
      <DashboardCard
        title={t("dashboard.observer.connectedPlayers.title")}
        description={t("dashboard.observer.connectedPlayers.description", { count: children.length })}
        icon={<Users className="h-4 w-4" />}
        badge={<ReadOnlyBadge />}
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link to="/connections">{t("dashboard.common.manage")} <ArrowRight className="ml-1 h-3 w-3" /></Link>
          </Button>
        }
      >
        {children.length === 0 ? (
          <div className="py-4 text-center">
            <p className="text-sm text-muted-foreground">{t("dashboard.observer.connectedPlayers.empty")}</p>
            <Button size="sm" variant="outline" className="mt-3" asChild>
              <Link to="/connections">{t("dashboard.observer.connectedPlayers.sendRequest")}</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {children.map((child) => (
              <Link
                key={child.id}
                to={`/child?child=${encodeURIComponent(child.id)}`}
                className="flex items-center gap-4 rounded-lg border border-border bg-secondary/30 p-4 transition-colors hover:bg-accent/20"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">
                  {child.firstName[0]}{child.lastName[0]}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-foreground">
                    {child.firstName} {child.lastName}
                  </p>
                  <p className="text-xs text-muted-foreground">{t("parent.open")}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        )}
        {notReadable.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {t("parent.notReadable", { names: notReadable.map((p) => p.firstName).join(", ") })}
          </p>
        )}
      </DashboardCard>

      {/* Calendar + Tournaments */}
      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCard
          title={t("dashboard.observer.schedule.title")}
          description={t("dashboard.observer.schedule.description")}
          icon={<Calendar className="h-4 w-4" />}
          badge={<ReadOnlyBadge />}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/calendar">{t("dashboard.common.fullCalendar")} <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          }
        >
          <div className="space-y-3">
            {upcomingEvents.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("dashboard.common.noUpcomingEvents")}</p>
            )}
            {upcomingEvents.map((event) => (
              <div key={event.id} className="flex items-start gap-3">
                <div className="mt-1.5 flex flex-col items-center">
                  <div className={`h-2.5 w-2.5 rounded-full ${eventTypeColor[event.type] || "bg-muted"}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{event.title}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {formatDate(event.startDate)}
                    {children.length > 1 && event.playerName && <span>· {event.playerName}</span>}
                    {event.location && <span>· {event.location}</span>}
                  </div>
                </div>
                <span className="mt-0.5 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                  {event.type}
                </span>
              </div>
            ))}
          </div>
        </DashboardCard>

        <DashboardCard
          title={t("dashboard.observer.playerTournaments.title")}
          description={t("dashboard.observer.playerTournaments.description")}
          icon={<Trophy className="h-4 w-4" />}
          badge={<ReadOnlyBadge />}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/tournaments">{t("dashboard.common.viewAll")} <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          }
        >
          <div className="space-y-3">
            {playerTournaments.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("dashboard.common.noTournamentsYet")}</p>
            )}
            {playerTournaments.map((pt) => (
              <div key={pt.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{pt.tournament.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {children.length > 1 && `${pt.playerName} · `}{pt.tournament.city}, {pt.tournament.country} · {pt.tournament.surface}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateRange(pt.tournament.startDate, pt.tournament.endDate)}
                  </p>
                </div>
                <StatusBadge status={pt.status} />
              </div>
            ))}
          </div>
        </DashboardCard>
      </div>

      {/* Finance + Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardCard
          title={t("dashboard.observer.finance.title")}
          description={t("dashboard.common.financeDescription")}
          icon={<Wallet className="h-4 w-4" />}
          badge={<ReadOnlyBadge />}
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/finance">{t("dashboard.common.details")} <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          }
        >
          {connectedPlayers.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-6 w-6 text-muted-foreground" />}
              title={t("dashboard.observer.finance.emptyTitle")}
              description={t("dashboard.observer.finance.emptyDescription")}
            />
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm text-muted-foreground">{t("dashboard.observer.finance.selectPrompt")}</p>
              <Button size="sm" variant="outline" className="mt-3" asChild>
                <Link to="/finance">{t("dashboard.observer.finance.open")}</Link>
              </Button>
            </div>
          )}
        </DashboardCard>

        <DashboardCard
          title={t("dashboard.common.recentNotifications")}
          description={t("dashboard.common.unreadCount", { count: unreadNotifications.length })}
          icon={<Bell className="h-4 w-4" />}
          badge={
            unreadNotifications.length > 0 ? (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                {unreadNotifications.length}
              </span>
            ) : undefined
          }
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link to="/notifications">{t("dashboard.common.viewAll")} <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          }
        >
          <div className="space-y-3">
            {inbox.length === 0 && (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("dashboard.common.noNotificationsYet")}</p>
            )}
            {inbox.slice(0, 3).map((notif) => (
              <Link key={notif.id} to={internalPath(notif.linkTo) ?? "/notifications"} className="flex items-start gap-3 rounded-md transition-colors hover:bg-accent/20">
                <div className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notif.read ? "bg-muted" : "bg-primary"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${notif.read ? "text-muted-foreground" : "font-medium text-foreground"}`}>
                    {notif.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{notif.message}</p>
                </div>
                <span className="shrink-0 text-[10px] text-muted-foreground">{formatDate(notif.createdAt)}</span>
              </Link>
            ))}
          </div>
        </DashboardCard>
      </div>
    </div>
  );
}
