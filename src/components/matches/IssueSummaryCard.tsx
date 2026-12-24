// ============================================================
// "What went wrong most, lately": the tags from the last few matches, counted.
//
// Each tag says in how many of the tagged matches it came up and how many of
// those were lost. Counts only: no advice and no verdict. The one-word marks
// (keeps coming back, new, gone quiet) are the server's fixed rules. A coach
// also gets a button into the Session Builder with the top tag preselected.
// ============================================================
import { Link } from "react-router-dom";
import { ArrowRight, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { useAuth } from "@/auth/AuthContext";
import { useT } from "@/lib/i18n";
import { usePlayerIssueSummary } from "@/hooks/api/matchIssues";
import { issueTagLabel } from "@/components/matches/issueTagLabel";
import { sessionBuilderHref } from "@/components/coach/entityLinks";
import { matchCountLabel } from "@/lib/stats/format";
import type { MatchIssueTag } from "@/types";

/** Past five the list stops answering "what most". */
const SHOWN = 5;

export interface IssueSummaryCardProps {
  /** Whose matches. The server checks the caller is this player or their coach. */
  playerId: string | undefined;
  /** How many recent matches to read (server default 5, max 20). */
  matches?: number;
  className?: string;
}

export function IssueSummaryCard({ playerId, matches, className }: IssueSummaryCardProps) {
  const { t } = useT();
  const { hasRole } = useAuth();
  const { data, isLoading, error, refetch } = usePlayerIssueSummary(playerId, matches);

  const mark = (tag: MatchIssueTag) =>
    data?.recurring.includes(tag) ? "recurring" : data?.fading.includes(tag) ? "fading" : data?.fresh.includes(tag) ? "fresh" : null;

  let body: React.ReactNode;
  if (isLoading || !playerId) {
    body = <p className="text-sm text-muted-foreground">{t("matchIssues.loading")}</p>;
  } else if (error || !data) {
    body = (
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-destructive">{t("matchIssues.error")}</p>
        <Button size="sm" variant="outline" onClick={() => void refetch()}>{t("matchIssues.retry")}</Button>
      </div>
    );
  } else if (data.totalEntries === 0) {
    body = (
      <p className="text-sm text-muted-foreground">
        {t(hasRole("coach") ? "statsRecord.issues.emptyCoach" : "statsRecord.issues.empty")}
      </p>
    );
  } else {
    const { matchesWithIssues, matchesConsidered } = data.window;
    body = (
      <div className="space-y-3">
        <ul className="divide-y divide-border">
          {data.byTag.slice(0, SHOWN).map((row) => {
            const kind = matchesWithIssues > 1 ? mark(row.tag) : null;
            return (
              <li key={row.tag} className="py-2 first:pt-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-foreground">{issueTagLabel(t, row.tag)}</span>
                  <span className="shrink-0 text-sm tabular-nums text-foreground">
                    {t("statsRecord.issues.inMatches", { count: row.matches, total: matchCountLabel(matchesWithIssues) })}
                  </span>
                </div>
                {(row.losses > 0 || kind) && (
                  <p className="text-xs text-muted-foreground">
                    {[
                      row.losses > 0 && t("statsRecord.issues.lost", { count: row.losses }),
                      kind && t(`statsRecord.issues.mark.${kind}`),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {matchesWithIssues < matchesConsidered && (
          <p className="text-xs text-muted-foreground">
            {t("statsRecord.issues.sample", { tagged: matchesWithIssues, total: matchCountLabel(matchesConsidered) })}
          </p>
        )}
        {data.nextStep && hasRole("coach") && (
          <Button asChild size="sm" variant="outline" className="gap-1 coarse:min-h-11">
            <Link to={sessionBuilderHref(data.nextStep.focusArea)}>
              {t("statsRecord.issues.build", { tag: issueTagLabel(t, data.nextStep.tag) })} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <DashboardCard
      title={t("statsRecord.issues.title")}
      description={t("statsRecord.issues.description")}
      icon={<Repeat className="h-4 w-4" />}
      className={className}
    >
      {body}
    </DashboardCard>
  );
}
