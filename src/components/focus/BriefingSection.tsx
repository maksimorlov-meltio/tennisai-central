// The coach's briefing on one player: the rules' findings with their counts,
// what has been logged since the last session, what has not been, and — when a
// provider is configured — a written version on request, labelled AI-written
// and shown beside the evidence. Nothing here is sent to the player.
import { useState } from "react";
import { Copy, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileSection } from "@/components/players/file/FileSection";
import { useBriefing, useWriteBriefing } from "@/hooks/api/focus";
import { formatDate, useT } from "@/lib/i18n";
import type { Briefing } from "@/types/focus";
import { itemEvidence, itemTitle, missingText } from "./focusText";

export function BriefingSection({ playerId, playerName }: { playerId: string; playerName: string }) {
  const { t } = useT();
  const { data, isLoading, error, refetch } = useBriefing(playerId);

  return (
    <FileSection
      id="briefing"
      title={t("focus.briefing.title")}
      description={t("focus.briefing.description")}
      icon={<Target className="h-4 w-4 text-primary" />}
      isLoading={isLoading}
      error={error}
      errorMessage={t("focus.briefing.error")}
      onRetry={() => void refetch()}
      empty={null}
    >
      {data && <Body data={data} playerId={playerId} playerName={playerName} />}
    </FileSection>
  );
}

function Body({ data, playerId, playerName }: { data: Briefing; playerId: string; playerName: string }) {
  const { t } = useT();
  const { focus, changes } = data;

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            {focus.items.length === 0 ? (
              <p className="text-sm text-foreground">
                {t(focus.status === "too_little_data" ? "focus.briefing.tooLittle" : "focus.briefing.nothing", { name: playerName })}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {focus.items.map((item) => (
                  <li key={`${item.code}-${item.tag ?? ""}`} className="py-2 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-foreground">{itemTitle(t, item, "coach")}</p>
                    <p className="break-words text-sm text-foreground">{itemEvidence(t, item, "coach")}</p>
                    <p className="text-xs text-muted-foreground">{t(`focus.confidence.${item.confidence}`)}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {t("focus.briefing.totals", focus.totals)} {t("focus.briefing.how")}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium text-foreground">{t("focus.briefing.since")}</h3>
            {!changes ? (
              <p className="text-xs text-muted-foreground">{t("focus.briefing.noSession")}</p>
            ) : (
              <ul className="text-xs text-muted-foreground">
                <li>{t("focus.briefing.sinceDate", { date: formatDate(changes.since, { day: "numeric", month: "short" }) })}</li>
                <li>{t("focus.briefing.sinceMatches", changes.matches)}</li>
                {changes.tags.length > 0 && (
                  <li>
                    {t("focus.briefing.sinceTags", {
                      tags: changes.tags.map((x) => `${t(`matchIssues.tags.${x.tag}`)} × ${x.count}`).join(", "),
                    })}
                  </li>
                )}
                <li>
                  {changes.checkIn
                    ? [
                        t("focus.briefing.sinceCheckIn"),
                        changes.checkIn.feeling && t(`training.feedback.feeling.${changes.checkIn.feeling}`),
                        changes.checkIn.energy !== null && t("coachFile.sessions.energy", { level: changes.checkIn.energy }),
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : t("focus.briefing.sinceNoCheckIn")}
                </li>
                {changes.restrings > 0 && <li>{t("focus.briefing.sinceRestrings", { count: changes.restrings })}</li>}
              </ul>
            )}
          </div>

          {focus.missing.length > 0 && (
            <div>
              <h3 className="text-xs font-medium text-foreground">{t("focus.briefing.notLogged")}</h3>
              <ul className="list-disc pl-4 text-xs text-muted-foreground">
                {focus.missing.map((m) => (
                  <li key={m.code}>{missingText(t, m, "coach")}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <Writeup data={data} playerId={playerId} />
      </div>
    </div>
  );
}

function Writeup({ data, playerId }: { data: Briefing; playerId: string }) {
  const { t, locale } = useT();
  const write = useWriteBriefing(playerId);
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const limits = data.writeup;

  if (!limits) return <p className="text-xs text-muted-foreground">{t("focus.ai.off")}</p>;

  const blocked =
    data.focus.status === "too_little_data"
      ? "focus.ai.tooLittle"
      : limits.usedThisMonth >= limits.monthlyLimit
        ? "focus.ai.monthly"
        : limits.usedToday >= limits.dailyLimit
          ? "focus.ai.daily"
          : limits.cooldownMinutesLeft > 0
            ? "focus.ai.cooldown"
            : null;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  };

  const status = (write.error as { status?: number } | null)?.status;
  const text = write.data?.writeup;

  return (
    <div className="space-y-2 border border-border p-3">
      <Button size="sm" className="coarse:min-h-11" disabled={blocked !== null || write.isPending} onClick={() => write.mutate(locale)}>
        {t(write.isPending ? "focus.ai.writing" : "focus.ai.write")}
      </Button>
      <p className="text-xs text-muted-foreground">
        {t("focus.ai.used", { used: limits.usedToday, limit: limits.dailyLimit })}
        {blocked && ` ${t(blocked, { minutes: limits.cooldownMinutesLeft })}`}
      </p>
      {write.isError && (
        <p role="alert" className="text-xs text-destructive">
          {t(status === 429 ? "focus.ai.refused" : status === 502 ? "focus.ai.unreadable" : "focus.ai.failed")}
        </p>
      )}
      {text && (
        <div className="space-y-2" aria-label={t("focus.ai.label")} role="group">
          <p className="text-xs font-semibold text-foreground">{t("focus.ai.label")}</p>
          <p className="break-words text-sm text-foreground">{text.briefing}</p>
          <ul className="space-y-1">
            {text.suggestions.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                <span className="min-w-0 flex-1 break-words">{s}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 coarse:min-h-11"
                  aria-label={t("focus.ai.copyOne", { n: i + 1 })}
                  onClick={() => void copy(s)}
                >
                  <Copy className="h-3 w-3" />
                </Button>
              </li>
            ))}
          </ul>
          {text.evidenceNote && <p className="text-xs text-muted-foreground">{text.evidenceNote}</p>}
          <Button
            size="sm"
            variant="outline"
            className="coarse:min-h-11"
            onClick={() => void copy([text.briefing, ...text.suggestions.map((s) => `- ${s}`)].join("\n"))}
          >
            {t("focus.ai.copyAll")}
          </Button>
          {copied && (
            <p role="status" className="text-xs text-muted-foreground">
              {t(copied === "ok" ? "focus.ai.copied" : "focus.ai.copyFailed")}
            </p>
          )}
          <p className="text-xs text-muted-foreground">{t("focus.ai.notSaved")}</p>
        </div>
      )}
    </div>
  );
}
