// ============================================================
// After a match is saved: what needs work, in up to three taps.
//
// Each tap is its own save through the existing match-issues endpoint, so
// closing the sheet at any moment loses nothing. Tapping again takes it back.
// ============================================================
import { useState } from "react";
import { issueTagLabel } from "@/components/matches/issueTagLabel";
import { QuickChip, QuickFormError } from "@/components/mobile/QuickSheetParts";
import { useAddMatchIssue, useDeleteMatchIssue } from "@/hooks/api/matchIssues";
import { useT } from "@/lib/i18n";
import { MATCH_ISSUE_TAGS, type MatchIssueTag } from "@/types/matchIssues";

/** The coach's brief asks for up to three. */
export const MAX_QUICK_TAGS = 3;

export function QuickMatchTags({ matchId, onTag }: { matchId: string; onTag: () => void }) {
  const { t } = useT();
  const add = useAddMatchIssue({ quiet: true });
  const remove = useDeleteMatchIssue({ quiet: true });
  /** Tag → the saved entry's id, or "" while the server has not answered. */
  const [picked, setPicked] = useState<Partial<Record<MatchIssueTag, string>>>({});
  const [failed, setFailed] = useState(false);
  const full = Object.keys(picked).length >= MAX_QUICK_TAGS;

  const put = (tag: MatchIssueTag, id: string | null) =>
    setPicked((prev) => {
      const next = { ...prev };
      if (id === null) delete next[tag];
      else next[tag] = id;
      return next;
    });

  const toggle = async (tag: MatchIssueTag) => {
    const id = picked[tag];
    if (id === "" || (id === undefined && full)) return;
    onTag();
    setFailed(false);
    try {
      if (id) {
        put(tag, null);
        await remove.mutateAsync({ id, matchId });
      } else {
        put(tag, "");
        put(tag, (await add.mutateAsync({ matchId, input: { tag } })).data.id);
      }
    } catch {
      put(tag, id ?? null); // back to what the server has
      setFailed(true);
    }
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium text-foreground">{t("quickMatch.tags.title")}</p>
        <p className="text-xs text-muted-foreground">{t("quickMatch.tags.hint", { max: MAX_QUICK_TAGS })}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("quickMatch.tags.title")}>
        {MATCH_ISSUE_TAGS.map((tag) => (
          <QuickChip key={tag} selected={tag in picked} onClick={() => void toggle(tag)}>
            {issueTagLabel(t, tag)}
          </QuickChip>
        ))}
      </div>
      {full && <p role="status" className="text-xs text-muted-foreground">{t("quickMatch.tags.full")}</p>}
      <QuickFormError message={failed ? t("quickMatch.tags.failed") : null} />
    </div>
  );
}
