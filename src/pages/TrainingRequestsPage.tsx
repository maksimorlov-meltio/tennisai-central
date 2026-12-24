// Training Requests — Player creates requests, Coach approves/rejects/reschedules
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";
import { useConnections } from "@/store/ConnectionStore";
import { interleave, slot, t as translate, useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/responsive-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, StatusBadge, ReadOnlyBanner, ReadOnlyBadge } from "@/components/ui/shared";
import { PageSkeleton } from "@/components/ui/PageSkeleton";
import {
  useTrainingRequests,
  useCreateTrainingRequest,
  useApproveTrainingRequest,
  useRejectTrainingRequest,
  useRescheduleTrainingRequest,
  useCancelTrainingRequest,
} from "@/hooks/api/queries";
import {
  Plus, Calendar, Clock, MapPin, User, Dumbbell, MessageSquare, Check, X, RefreshCw, Send, AlertCircle,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import type { TrainingRequest, TrainingType, TrainingRequestStatus } from "@/types";

// Keys only; the names come from the shared `training.type.*` vocabulary so a
// request and the training it becomes are never worded differently.
const TRAINING_TYPES: TrainingType[] = [
  "individual",
  "team",
  "match_practice",
  "fitness",
  "recovery",
  "tactical",
];

const trainingTypeLabel = (type: string) =>
  TRAINING_TYPES.includes(type as TrainingType) ? translate(`training.type.${type}`) : type;

const STATUS_TABS: TrainingRequestStatus[] = ["pending", "approved", "rejected", "reschedule_proposed", "cancelled"];

function RequestStatusBadge({ status }: { status: TrainingRequestStatus }) {
  const styles: Record<TrainingRequestStatus, string> = {
    pending: "bg-primary/10 text-primary dark:text-primary",
    approved: "bg-primary/10 text-primary",
    rejected: "bg-destructive/10 text-destructive",
    reschedule_proposed: "bg-muted text-foreground dark:text-foreground",
    cancelled: "bg-muted text-muted-foreground",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${styles[status]}`}>{translate(`requests.status.${status}`)}</span>;
}

// ─── Player Request Form ───
function PlayerRequestForm({ open, onOpenChange, coaches }: {
  open: boolean; onOpenChange: (o: boolean) => void; coaches: { id: string; name: string }[];
}) {
  const { user } = useAuth();
  const { t } = useT();
  const createMut = useCreateTrainingRequest();
  const [form, setForm] = useState({
    preferredDate: "",
    preferredStartTime: "09:00",
    preferredEndTime: "10:30",
    trainingType: "individual" as TrainingType,
    location: "",
    notes: "",
    priority: "normal" as "normal" | "high",
  });

  const [chosen, setChosen] = useState("");
  const { id: coachId, name: coachName } = coaches.find((c) => c.id === chosen) ?? coaches[0];

  const valid = form.preferredDate && form.preferredStartTime && form.preferredEndTime;

  const handleSubmit = () => {
    if (!user) return;
    createMut.mutate({
      playerId: user.id,
      playerName: `${user.firstName} ${user.lastName}`,
      coachId,
      coachName,
      ...form,
    }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Send className="h-4 w-4 text-primary" /> {t("requests.form.title")}</DialogTitle>
          <DialogDescription>{t("requests.form.description", { coach: coachName })}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {coaches.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="request-coach">{t("accountStatus.requests.coach")}</Label>
              <Select value={coachId} onValueChange={setChosen}>
                <SelectTrigger id="request-coach"><SelectValue /></SelectTrigger>
                <SelectContent>{coaches.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="request-date">{t("requests.form.date")}</Label>
            <Input id="request-date" aria-required="true" type="date" value={form.preferredDate} onChange={(e) => setForm((f) => ({ ...f, preferredDate: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="request-start">{t("requests.form.startTime")}</Label>
              <Input id="request-start" aria-required="true" type="time" value={form.preferredStartTime} onChange={(e) => setForm((f) => ({ ...f, preferredStartTime: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="request-end">{t("requests.form.endTime")}</Label>
              <Input id="request-end" aria-required="true" type="time" value={form.preferredEndTime} onChange={(e) => setForm((f) => ({ ...f, preferredEndTime: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="request-type">{t("requests.form.type")}</Label>
              <Select value={form.trainingType} onValueChange={(v) => setForm((f) => ({ ...f, trainingType: v as TrainingType }))}>
                <SelectTrigger id="request-type"><SelectValue /></SelectTrigger>
                <SelectContent>{TRAINING_TYPES.map((type) => <SelectItem key={type} value={type}>{t(`training.type.${type}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="request-priority">{t("requests.form.priority")}</Label>
              <Select value={form.priority} onValueChange={(v) => setForm((f) => ({ ...f, priority: v as "normal" | "high" }))}>
                <SelectTrigger id="request-priority"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="normal">{t("requests.form.priorityNormal")}</SelectItem><SelectItem value="high">{t("requests.form.priorityHigh")}</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="request-location">{t("requests.form.location")} <span className="text-muted-foreground">{t("requests.form.optional")}</span></Label>
            <Input id="request-location" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} placeholder={t("requests.form.locationPlaceholder")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="request-notes">{t("requests.form.notes")} <span className="text-muted-foreground">{t("requests.form.optional")}</span></Label>
            <Textarea id="request-notes" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder={t("requests.form.notesPlaceholder")} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={handleSubmit} disabled={!valid || createMut.isPending}>
            {createMut.isPending ? t("requests.form.sending") : t("requests.form.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Coach Action Drawer ───
function CoachRequestDrawer({ request, open, onOpenChange }: {
  request: TrainingRequest | null; open: boolean; onOpenChange: (o: boolean) => void;
}) {
  const { t } = useT();
  const approveMut = useApproveTrainingRequest();
  const rejectMut = useRejectTrainingRequest();
  const rescheduleMut = useRescheduleTrainingRequest();

  const [mode, setMode] = useState<"view" | "reschedule">("view");
  const [message, setMessage] = useState("");
  const [rescheduleForm, setRescheduleForm] = useState({ proposedDate: "", proposedStartTime: "09:00", proposedEndTime: "10:30" });

  if (!request) return null;
  const isPending = request.status === "pending";
  const typeLabel = trainingTypeLabel(request.trainingType);

  const handleApprove = () => {
    approveMut.mutate({ id: request.id, coachMessage: message || undefined }, { onSuccess: () => onOpenChange(false) });
  };
  const handleReject = () => {
    rejectMut.mutate({ id: request.id, coachMessage: message || undefined }, { onSuccess: () => onOpenChange(false) });
  };
  const handleReschedule = () => {
    rescheduleMut.mutate({ id: request.id, data: { ...rescheduleForm, coachMessage: message || undefined } }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2"><Dumbbell className="h-4 w-4 text-primary" /> {t("requests.detail.title")}</SheetTitle>
        </SheetHeader>
        <div className="mt-4 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                {request.playerName.split(" ").map((n) => n[0]).join("")}
              </div>
              <div>
                <p className="font-semibold text-foreground">{request.playerName}</p>
                <p className="text-xs text-muted-foreground">{typeLabel}</p>
              </div>
            </div>
            <RequestStatusBadge status={request.status} />
          </div>

          {request.priority === "high" && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 px-3 py-2">
              <AlertCircle className="h-4 w-4 text-primary dark:text-primary" />
              <span className="text-sm font-medium text-primary dark:text-primary">{t("requests.highPriority")}</span>
            </div>
          )}

          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="h-4 w-4" />
              <span>{request.preferredDate}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>{request.preferredStartTime} – {request.preferredEndTime}</span>
            </div>
            {request.location && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4" />
                <span>{request.location}</span>
              </div>
            )}
          </div>

          {request.notes && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <MessageSquare className="h-3 w-3" /> {t("requests.detail.playerNotes")}
              </div>
              <p className="text-sm text-foreground">{request.notes}</p>
            </div>
          )}

          {request.status === "reschedule_proposed" && request.proposedDate && (
            <div className="rounded-lg border border-border bg-muted p-3">
              <div className="mb-1 text-xs font-medium text-foreground dark:text-foreground">{t("requests.detail.proposedTime")}</div>
              <p className="text-sm text-foreground dark:text-foreground">
                {request.proposedDate} · {request.proposedStartTime} – {request.proposedEndTime}
              </p>
            </div>
          )}

          {request.coachMessage && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3">
              <div className="mb-1 text-xs font-medium text-muted-foreground">{t("requests.detail.coachResponse")}</div>
              <p className="text-sm text-foreground">{request.coachMessage}</p>
            </div>
          )}

          {isPending && mode === "view" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="request-respond-message">{t("requests.detail.messageToPlayer")} <span className="text-muted-foreground">{t("requests.form.optional")}</span></Label>
                <Textarea id="request-respond-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("requests.detail.messagePlaceholder")} rows={2} />
              </div>
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button onClick={handleApprove} disabled={approveMut.isPending} className="gap-1.5">
                  <Check className="h-3.5 w-3.5" /> {approveMut.isPending ? t("requests.detail.approving") : t("requests.detail.approve")}
                </Button>
                <Button variant="outline" onClick={() => setMode("reschedule")} className="gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5" /> {t("requests.detail.proposeNewTime")}
                </Button>
                <Button variant="outline" onClick={handleReject} disabled={rejectMut.isPending} className="gap-1.5 text-destructive hover:text-destructive">
                  <X className="h-3.5 w-3.5" /> {rejectMut.isPending ? t("requests.detail.declining") : t("requests.detail.decline")}
                </Button>
              </div>
            </>
          )}

          {isPending && mode === "reschedule" && (
            <>
              <div className="border-t border-border pt-4 space-y-4">
                <p className="text-sm font-medium text-foreground">{t("requests.detail.proposeNewTime")}</p>
                <div className="space-y-1.5">
                  <Label htmlFor="request-reschedule-date">{t("requests.detail.date")}</Label>
                  <Input id="request-reschedule-date" type="date" value={rescheduleForm.proposedDate} onChange={(e) => setRescheduleForm((f) => ({ ...f, proposedDate: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="request-reschedule-start">{t("requests.detail.start")}</Label>
                    <Input id="request-reschedule-start" type="time" value={rescheduleForm.proposedStartTime} onChange={(e) => setRescheduleForm((f) => ({ ...f, proposedStartTime: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="request-reschedule-end">{t("requests.detail.end")}</Label>
                    <Input id="request-reschedule-end" type="time" value={rescheduleForm.proposedEndTime} onChange={(e) => setRescheduleForm((f) => ({ ...f, proposedEndTime: e.target.value }))} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="request-reschedule-message">{t("requests.detail.message")}</Label>
                  <Textarea id="request-reschedule-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("requests.detail.reschedulePlaceholder")} rows={2} />
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={handleReschedule} disabled={!rescheduleForm.proposedDate || rescheduleMut.isPending}>
                  {rescheduleMut.isPending ? t("requests.detail.sending") : t("requests.detail.sendProposal")}
                </Button>
                <Button variant="outline" onClick={() => setMode("view")}>{t("common.cancel")}</Button>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Cancel confirmation ───
function CancelRequestDialog({ open, onOpenChange, request, onConfirm, loading }: {
  open: boolean; onOpenChange: (o: boolean) => void; request: TrainingRequest; onConfirm: () => void; loading?: boolean;
}) {
  const { t } = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("requests.cancelDialog.title")}</DialogTitle>
          <DialogDescription>
            {interleave(
              t("requests.cancelDialog.body", {
                coach: request.coachName,
                date: slot(0),
                time: `${request.preferredStartTime} – ${request.preferredEndTime}`,
              }),
              [<span key="date" className="font-semibold text-foreground">{request.preferredDate}</span>],
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("requests.cancelDialog.keep")}</Button>
          <Button variant="destructive" disabled={loading} onClick={() => { onConfirm(); onOpenChange(false); }}>
            <X className="mr-1.5 h-4 w-4" /> {loading ? t("requests.cancelDialog.cancelling") : t("requests.cancelDialog.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Page ───
export default function TrainingRequestsPage() {
  const { t } = useT();
  const { user } = useAuth();
  const { activeRelationships, connectedPlayers } = useConnections();
  const role = user?.role ?? "player";
  const isPlayer = role === "player";
  const isCoach = role === "coach";
  const isObserver = role === "observer";

  const { data: requests = [], isLoading, error, refetch } = useTrainingRequests();
  const cancelMut = useCancelTrainingRequest();

  const [formOpen, setFormOpen] = useState(false);
  const [detailRequest, setDetailRequest] = useState<TrainingRequest | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TrainingRequestStatus | "all">("all");
  const [cancelTarget, setCancelTarget] = useState<TrainingRequest | null>(null);

  // For player: every connected coach, so the request can go to any of them.
  const coaches = useMemo(() => {
    if (!isPlayer) return [];
    const byId = new Map<string, { id: string; name: string }>();
    for (const r of activeRelationships) {
      const isFrom = r.fromUserId === user?.id;
      if ((isFrom ? r.toUserRole : r.fromUserRole) !== "coach") continue;
      const id = isFrom ? r.toUserId : r.fromUserId;
      byId.set(id, { id, name: isFrom ? r.toUserName : r.fromUserName });
    }
    return [...byId.values()];
  }, [activeRelationships, isPlayer, user?.id]);
  const hasCoach = coaches.length > 0;

  // Filter requests by role
  const filtered = useMemo(() => {
    let list = requests;
    if (isPlayer) list = requests.filter((r) => r.playerId === user?.id);
    if (isCoach) list = requests.filter((r) => r.coachId === user?.id);
    if (isObserver) list = [];
    if (statusFilter !== "all") list = list.filter((r) => r.status === statusFilter);
    return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [requests, isPlayer, isCoach, isObserver, user?.id, statusFilter]);

  const pendingCount = requests.filter((r) => r.status === "pending" && (isCoach ? r.coachId === user?.id : r.playerId === user?.id)).length;

  if (isLoading) return <PageSkeleton variant="list" />;
  if (error) return <ErrorState error={error} message={t("states.load.requests")} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">{t("requests.title")}</h1>
            {isObserver && <ReadOnlyBadge />}
            {pendingCount > 0 && <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{pendingCount}</span>}
          </div>
          <p className="text-muted-foreground">{isPlayer ? t("requests.subtitle.player") : isCoach ? t("requests.subtitle.coach") : t("requests.subtitle.observer")}</p>
        </div>
        {isPlayer && hasCoach && (
          <Button className="gap-2 self-start" onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" /> {t("requests.request")}
          </Button>
        )}
      </div>

      {isObserver && <ReadOnlyBanner />}

      {isPlayer && !hasCoach && (
        <div className="rounded-lg border border-primary/25 bg-primary/10 p-4">
          <p className="text-sm text-primary dark:text-primary">
            <AlertCircle className="mr-1.5 inline h-4 w-4" />
            {t("requests.needCoach")}
          </p>
        </div>
      )}

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
        <TabsList>
          <TabsTrigger value="all">{t("requests.tabs.all")}</TabsTrigger>
          <TabsTrigger value="pending">{pendingCount > 0 ? t("requests.pendingWithCount", { count: pendingCount }) : t("requests.tabs.pending")}</TabsTrigger>
          <TabsTrigger value="approved">{t("requests.tabs.approved")}</TabsTrigger>
          <TabsTrigger value="reschedule_proposed">{t("requests.tabs.rescheduled")}</TabsTrigger>
          <TabsTrigger value="rejected">{t("requests.tabs.declined")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        statusFilter !== "all" ? (
          <EmptyState icon={<Dumbbell className="h-6 w-6 text-muted-foreground" />} title={t("empty.trainingRequests.filtered.title")} description={t("empty.trainingRequests.filtered.description")} />
        ) : (
          // First run. A player with a coach asks for a session right here;
          // without one, the next step is connecting a coach. A coach with no
          // players cannot receive a request yet, so the step is adding one.
          <EmptyState
            icon={<Dumbbell className="h-6 w-6 text-muted-foreground" />}
            title={t("empty.trainingRequests.title")}
            description={isCoach ? t("empty.trainingRequests.coach.description") : t("empty.trainingRequests.player.description")}
            action={
              isPlayer ? (
                hasCoach ? (
                  <Button onClick={() => setFormOpen(true)} className="gap-1.5"><Plus className="h-4 w-4" /> {t("empty.trainingRequests.player.actionRequest")}</Button>
                ) : (
                  <Button asChild className="gap-1.5"><Link to="/connections">{t("empty.trainingRequests.player.actionConnect")}</Link></Button>
                )
              ) : isCoach && connectedPlayers.length === 0 ? (
                <Button asChild className="gap-1.5"><Link to="/connections">{t("empty.trainingRequests.coach.actionConnect")}</Link></Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const typeLabel = trainingTypeLabel(req.trainingType);
            return (
              <button
                key={req.id}
                onClick={() => { setDetailRequest(req); setDetailOpen(true); }}
                className="flex w-full items-start gap-4 rounded-xl border border-border bg-card p-4 text-left transition-all hover:border-primary/20 hover:bg-accent/20"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {req.playerName.split(" ").map((n) => n[0]).join("")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground">{isCoach ? req.playerName : typeLabel}</h3>
                    <RequestStatusBadge status={req.status} />
                    {req.priority === "high" && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary dark:text-primary">{t("requests.highPriority")}</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {req.preferredDate}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {req.preferredStartTime} – {req.preferredEndTime}</span>
                    {req.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {req.location}</span>}
                    {isPlayer && <span className="flex items-center gap-1"><User className="h-3 w-3" /> {req.coachName}</span>}
                  </div>
                  {req.notes && <p className="mt-1 text-xs text-muted-foreground line-clamp-1">{req.notes}</p>}
                </div>
                {isPlayer && req.status === "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    title={t("requests.cancelTitle")}
                    aria-label={t("requests.cancelAria", { type: typeLabel, date: req.preferredDate })}
                    disabled={cancelMut.isPending}
                    onClick={(e) => { e.stopPropagation(); setCancelTarget(req); }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </button>
            );
          })}
        </div>
      )}

      {hasCoach && <PlayerRequestForm open={formOpen} onOpenChange={setFormOpen} coaches={coaches} />}
      <CoachRequestDrawer request={detailRequest} open={detailOpen} onOpenChange={(o) => { setDetailOpen(o); if (!o) setDetailRequest(null); }} />
      {cancelTarget && (
        <CancelRequestDialog
          open={!!cancelTarget}
          onOpenChange={(o) => { if (!o) setCancelTarget(null); }}
          request={cancelTarget}
          loading={cancelMut.isPending}
          onConfirm={() => { cancelMut.mutate(cancelTarget.id); setCancelTarget(null); }}
        />
      )}
    </div>
  );
}
