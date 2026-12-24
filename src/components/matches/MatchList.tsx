// ============================================================
// Match history — one row per logged match, expandable to the percentages
// computed from that match's raw counts. Anything not counted shows "—".
// ============================================================

import { useState } from "react";
import { ChevronDown, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatMatchDate,
  formatScore,
  matchFormatLabel,
  surfaceLabel,
} from "@/lib/stats/format";
import { formatSetupTension } from "@/lib/equipment/tension";
import type { MatchView } from "@/types";
import { MatchDetailPanel } from "@/components/stats/MatchDetailPanel";
import { useT } from "@/lib/i18n";

function ResultBadge({ result }: { result?: string }) {
  const { t } = useT();
  if (result !== "win" && result !== "loss") {
    return (
      <span className="inline-flex items-center bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        {t("matches.result.badgeNotRecorded")}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
        result === "win" ? "bg-primary/10 text-primary" : "bg-muted text-foreground",
      )}
    >
      {result === "win" ? t("matches.result.win") : t("matches.result.loss")}
    </span>
  );
}

export interface MatchListProps {
  matches: MatchView[];
  onEdit: (match: MatchView) => void;
  onDelete: (match: MatchView) => void;
  busyId?: string;
}

export function MatchList({ matches, onEdit, onDelete, busyId }: MatchListProps) {
  const { t, formatNumber } = useT();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="divide-y divide-border border border-border bg-card">
      {matches.map((match) => {
        const isOpen = openId === match.id;
        return (
          <div key={match.id}>
            <div className="flex flex-wrap items-start justify-between gap-3 p-4">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : match.id)}
                aria-expanded={isOpen}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <ChevronDown
                  className={cn(
                    "mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                    isOpen && "rotate-180",
                  )}
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {match.opponentName ?? t("matches.opponentNotRecorded")}
                    </span>
                    <ResultBadge result={match.result} />
                    {match.resultFromScore && (
                      <span className="text-xs text-muted-foreground">{t("statsRecord.fromScoreShort")}</span>
                    )}
                  </div>
                  <p className="text-sm text-foreground">{formatScore(match.scoreSets)}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatMatchDate(match.date)}
                    {" · "}
                    {surfaceLabel(match.surface)} · {match.indoorOutdoor === "indoor" ? t("matches.setting.indoor") : t("matches.setting.outdoor")} ·{" "}
                    {matchFormatLabel(match.format)}
                    {match.competition ? ` · ${match.competition}` : ""}
                  </p>
                  {match.racketName && (
                    <p className="text-xs text-muted-foreground">
                      {match.racketName}
                      {" · "}
                      {match.racketSetup
                        ? formatSetupTension(match.racketSetup.tensionMainsKg, match.racketSetup.tensionCrossesKg, (n) => formatNumber(n))
                        : t("matches.racketUnknownTension")}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => onEdit(match)}
                  aria-label={t("matches.editAria")}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => onDelete(match)}
                  disabled={busyId === match.id}
                  aria-label={t("matches.deleteAria")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {isOpen && <MatchDetailPanel match={match} />}
          </div>
        );
      })}
    </div>
  );
}
