import { useT } from "@/lib/i18n";
import type { LoadFigures } from "@/types/academies";

const WINDOWS = ["last7", "last28", "next7"] as const;

/** One coach's figures, each beside the academy's average once there is someone to compare with. */
export function CoachLoadFigures({ load, average }: { load: LoadFigures; average: LoadFigures | null }) {
  const { t, formatNumber } = useT();
  const volume = (v: LoadFigures["last7"]) =>
    t("academy.load.value", { sessions: v.sessions, hours: formatNumber(v.hours) });
  const row = (label: string, mine: string, theirs: string | null) => (
    <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium tabular-nums text-foreground">
        {mine}
        {theirs !== null && (
          <span className="block text-xs font-normal text-muted-foreground">
            {t("academy.load.average", { value: theirs })}
          </span>
        )}
      </dd>
    </div>
  );
  return (
    <dl className="divide-y divide-border border-y border-border">
      {row(
        t("academy.load.players"),
        formatNumber(load.assignedPlayers),
        average && formatNumber(average.assignedPlayers),
      )}
      {WINDOWS.map((w) => row(t(`academy.load.${w}`), volume(load[w]), average && volume(average[w])))}
    </dl>
  );
}

/** The lowest, highest and average across coaches, stated and left for the admin to judge. */
export function LoadSpread({ coaches, average }: { coaches: LoadFigures[]; average: LoadFigures | null }) {
  const { t, formatNumber } = useT();
  if (coaches.length < 2 || !average) return null;
  const line = (key: string, pick: (f: LoadFigures) => number) => {
    const values = coaches.map(pick);
    return t(`academy.load.${key}`, {
      min: formatNumber(Math.min(...values)),
      max: formatNumber(Math.max(...values)),
      average: formatNumber(pick(average)),
    });
  };
  return (
    <ul className="space-y-1 text-sm text-foreground" data-testid="load-spread">
      <li>{line("spreadPlayers", (f) => f.assignedPlayers)}</li>
      <li>{line("spreadPast", (f) => f.last28.hours)}</li>
      <li>{line("spreadNext", (f) => f.next7.hours)}</li>
    </ul>
  );
}
