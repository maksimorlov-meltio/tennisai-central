// Results per racket AND tension: the split a player changing string tension
// wants. Serve and rally figures appear only where somebody counted them.
import { SplitResult } from "@/components/stats/SplitResult";
import { canStatePct, formatOutOf, formatPct, formatRatio, hasValue, matchCountLabel } from "@/lib/stats/format";
import { formatSetupTension } from "@/lib/equipment/tension";
import { useT } from "@/lib/i18n";
import type { PctMinimum, RacquetSplitStats } from "@/types";

function RacquetSplitRow({ split, minimum }: { split: RacquetSplitStats; minimum: PctMinimum }) {
  const { t, formatNumber } = useT();
  const tension =
    split.tensionMainsKg === null
      ? t("stats.racquets.unknownTension")
      : formatSetupTension(split.tensionMainsKg, split.tensionCrossesKg, (n) => formatNumber(n));
  const serve = split.firstServePct;
  const counted = [
    hasValue(serve) && {
      label: t("stats.racquets.firstServe"),
      value: canStatePct(serve, minimum) ? formatPct(serve) : formatOutOf(serve.won ?? 0, serve.total ?? 0),
      sample: serve.sample,
    },
    hasValue(split.winnerToUnforcedRatio) && {
      label: t("stats.racquets.ratio"),
      value: formatRatio(split.winnerToUnforcedRatio),
      sample: split.winnerToUnforcedRatio.sample,
    },
  ].filter(Boolean) as { label: string; value: string; sample: number }[];

  return (
    <div className="space-y-1.5 border-b border-border py-3 first:pt-0 last:border-b-0">
      <SplitResult
        label={
          <>
            {split.racketName} <span className="font-normal text-muted-foreground">{tension}</span>
          </>
        }
        split={split}
        minResults={minimum.results}
      />
      {counted.map((c) => (
        <p key={c.label} className="text-xs text-muted-foreground">
          {c.label} <span className="font-medium text-foreground">{c.value}</span> (
          {t("matches.sampleFrom", { sample: matchCountLabel(c.sample) })})
        </p>
      ))}
    </div>
  );
}

export function RacquetSplitList({ splits, untagged, minimum }: {
  splits: RacquetSplitStats[];
  untagged: number;
  minimum: PctMinimum;
}) {
  const { t } = useT();
  return (
    <div>
      {splits.map((split) => (
        <RacquetSplitRow
          key={`${split.racketItemId}|${split.tensionMainsKg ?? "?"}|${split.tensionCrossesKg ?? "?"}`}
          split={split}
          minimum={minimum}
        />
      ))}
      {untagged > 0 && <p className="pt-3 text-xs text-muted-foreground">{t("stats.racquets.untagged", { count: untagged })}</p>}
    </div>
  );
}
