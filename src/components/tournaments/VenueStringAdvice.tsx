// ============================================================
// "For this event, string at X instead of Y."
//
// Lives in the tournament conditions panel and nowhere else: that is where a
// player looks at one event, whichever one they picked, with its weather and
// surface already on screen. The numbers and the reasons come from the server's
// deterministic engine; this only puts them into the reader's language.
// ============================================================
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/api/client";
import { stringAdviceApi, type AdviceReason } from "@/api/endpoints/stringAdvice";
import { useT } from "@/lib/i18n";
import { formatTensionKg } from "@/lib/equipment/tension";

/** Ordinary (not event) reasons that move a tension — shown when they explain part of the number. */
const TENSION_REASONS = new Set([
  "band_unknown",
  "tension_softer",
  "tension_capped_lower_half",
  "tension_control",
  "tension_stiff_frame",
  "tension_lower_half",
  "tension_midpoint",
  "pattern_open",
  "pattern_dense",
]);

export function VenueStringAdvice({
  tournamentId,
  playerId,
  playerName,
  isSelf,
}: {
  tournamentId: string;
  /** Null while a coach has not chosen a player yet. */
  playerId: string | null;
  playerName?: string;
  /** The reader is the player: "your usual" rather than "the usual". */
  isSelf: boolean;
}) {
  const { t, formatNumber } = useT();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["stringAdvice", playerId, tournamentId],
    queryFn: () => stringAdviceApi.forTournament(playerId!, tournamentId),
    enabled: Boolean(playerId),
    retry: (count, e) => !(e instanceof ApiError && e.status < 500) && count < 2,
  });

  const kg = (n: number) => formatTensionKg(n, formatNumber);
  const reasonText = (r: AdviceReason): string => {
    const key = `stringVenue.reason.${r.code}`;
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(r.params)) if (typeof v !== "boolean") vars[k] = v;
    const text = t(key, vars);
    return text === key ? r.textEn : text;
  };

  const who = isSelf ? "self" : "other";
  const venue = data?.venue;
  const headline = venue
    ? venue.headline === "change"
      ? t(`stringVenue.change.${venue.comparedWith === "last_job" ? who : "start"}`, { x: kg(venue.eventKg), y: kg(venue.insteadOfKg) })
      : t(`stringVenue.${venue.headline}.${who}`, { x: kg(venue.eventKg) })
    : null;
  // Part of the difference is ordinary advice for this racket, not the event.
  const others =
    data && venue && Math.abs(venue.eventKg - venue.insteadOfKg - venue.deltaKg) >= 0.5
      ? data.reasons.filter((r) => TENSION_REASONS.has(r.code))
      : [];

  return (
    <section className="space-y-2 border border-border p-3" data-testid="venue-strings">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          <Zap className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {playerName && !isSelf ? t("stringVenue.titleFor", { name: playerName }) : t("stringVenue.title")}
        </h3>
        {venue && (
          <Badge variant="secondary" className="text-[10px] font-normal">
            {t(`stringVenue.confidence.${venue.confidence}`)}
          </Badge>
        )}
      </div>

      {!playerId ? (
        <p className="text-xs text-muted-foreground">{t("stringVenue.pickPlayer")}</p>
      ) : isLoading ? (
        <Skeleton className="h-10 w-full" aria-busy="true" />
      ) : error instanceof ApiError && error.status === 404 ? (
        <p className="text-xs text-muted-foreground">
          {t(`stringVenue.noRacket.${who}`)}{" "}
          {isSelf && (
            <Link to="/equipment" className="font-medium text-primary hover:underline">
              {t("stringVenue.addRacket")}
            </Link>
          )}
        </p>
      ) : error || !data || !venue ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          {t("stringVenue.loadError")}
          <Button variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => void refetch()}>
            {t("stringVenue.retry")}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-foreground" data-testid="venue-strings-headline">{headline}</p>
          <p className="text-xs text-muted-foreground">{t("stringVenue.racketLine", { racket: data.racketName })}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            {venue.reasons.map((r) => <li key={r.code}>{reasonText(r)}</li>)}
          </ul>
          <p className="text-xs text-muted-foreground" data-testid="venue-strings-basis">
            {t(`stringVenue.basis.${venue.basis ?? "none"}`, { years: venue.basedOnYears ?? 0 })}
          </p>
          {others.length > 0 && (
            <div className="space-y-0.5 text-xs text-muted-foreground" data-testid="venue-strings-others">
              <p>{t("stringVenue.alsoInNumber")}</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {others.map((r) => <li key={r.code}>{reasonText(r)}</li>)}
              </ul>
            </div>
          )}
          {data.cautions.length > 0 && <p className="text-xs text-foreground">{t("stringVenue.caution")}</p>}
        </>
      )}
    </section>
  );
}
