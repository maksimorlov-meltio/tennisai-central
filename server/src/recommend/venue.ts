// ============================================================================
// TennisAI — what one tournament does to the tension (deterministic)
//
// The strings engine works out a tension for the racket and the player. This
// file answers the next question a stringer is asked: "and for THIS event?"
// It reads two things about the event — the air (density, from the shared
// conditions physics) and the surface — turns each into a small step, combines
// them, and then applies the limits that matter more than either.
//
// Every rule, its source and its size is in docs/recommendations.md ("Venue
// adjustment"). The sources agree on directions; the sizes are small on
// purpose and never quoted as measured.
//
// Pure: no Prisma, no clock, no network.
// ============================================================================

import type { ConditionsPhysics } from "../conditions/physics";
import type { AgeBand } from "./profileFacts";
import { type Reason, clamp, reason } from "./types";

/** How the air figures were obtained. "indoor" = hall assumptions, not weather. */
export type VenueBasis = "forecast" | "typical" | "observed" | "indoor";

export interface EventFacts {
  id?: string;
  name: string;
  startDate: string;
  /** As stored on the tournament: "Clay", "Hard", "Grass", "Carpet", "Unknown". */
  surface?: string;
  indoorOutdoor?: string;
  /**
   * From conditions/physics.ts — reused, never recomputed here. Null when the
   * conditions service had no temperature to work from: the engine then says so
   * and changes nothing for the air.
   */
  physics: ConditionsPhysics | null;
  basis?: VenueBasis;
  /** Years averaged — only for `typical`. */
  basedOnYears?: number;
  /** True when the altitude was unknown and sea level was assumed. */
  altitudeAssumed?: boolean;
}

/** Air density vs a mild sea-level day, %. */
const THIN_AIR_PCT = -3;
const VERY_THIN_AIR_PCT = -8;
const HEAVY_AIR_PCT = 3;
const VERY_HEAVY_AIR_PCT = 8;
/** One step for moving between clay and a faster surface. */
export const SURFACE_STEP_KG = 0.5;
/** Air and surface together never move the tension by more than this. */
export const MAX_VENUE_DELTA_KG = 1;

type SurfaceKind = "clay" | "hard" | "grass" | "indoor";

/** Carpet, "Unknown" and anything else are undefined: there is no rule for them. */
export function surfaceKind(raw: string | undefined): SurfaceKind | undefined {
  const s = raw?.trim().toLowerCase() ?? "";
  if (s.includes("clay")) return "clay";
  if (s.includes("artificial") || s.includes("synthetic")) return undefined;
  if (s.includes("grass")) return "grass";
  if (s.includes("hard")) return "hard";
  if (s.includes("indoor")) return "indoor";
  return undefined;
}

function basisNote(e: EventFacts): string {
  const altitude = e.altitudeAssumed ? " The altitude is not known, so sea level is assumed." : "";
  switch (e.basis) {
    case "forecast":
      return ` This uses the weather forecast.${altitude}`;
    case "typical":
      return ` It is too early for a forecast, so this uses the average of the same date over ${e.basedOnYears ?? "several"} previous years.${altitude}`;
    case "observed":
      return ` This uses the weather recorded on the day.${altitude}`;
    case "indoor":
      return ` Indoors, so ordinary hall temperature is assumed instead of the weather.${altitude}`;
    default:
      return altitude;
  }
}

/** What the air asks for, before any limit. */
function airStep(e: EventFacts, reasons: Reason[]): number {
  if (!e.physics) {
    reasons.push(
      reason(
        "conditions_unavailable",
        { tournament: e.name },
        `${e.name}: no temperature or altitude data is available, so nothing was adjusted for the air.`,
      ),
    );
    return 0;
  }
  const pct = e.physics.densityVsReferencePct;
  let delta = 0;
  if (pct <= VERY_THIN_AIR_PCT) delta = 1;
  else if (pct <= THIN_AIR_PCT) delta = 0.5;
  else if (pct >= VERY_HEAVY_AIR_PCT) delta = -1;
  else if (pct >= HEAVY_AIR_PCT) delta = -0.5;

  const note = basisNote(e);
  const params = {
    tournament: e.name,
    densityVsReferencePct: pct,
    absPct: Math.abs(pct),
    absKg: Math.abs(delta),
    deltaKg: delta,
    basis: e.basis ?? "unknown",
    basedOnYears: e.basedOnYears ?? 0,
    altitudeAssumed: Boolean(e.altitudeAssumed),
  };
  if (delta > 0) {
    reasons.push(
      reason(
        "conditions_hot_thin",
        params,
        `${e.name}: the air is ${Math.abs(pct)}% thinner than a mild sea-level day, so the ball flies further — a reason for ${delta} kg more.${note}`,
      ),
    );
  } else if (delta < 0) {
    reasons.push(
      reason(
        "conditions_cold_heavy",
        params,
        `${e.name}: the air is ${pct}% heavier than a mild sea-level day, so the ball drops shorter — a reason for ${Math.abs(delta)} kg less.${note}`,
      ),
    );
  } else {
    reasons.push(reason("conditions_neutral", params, `${e.name}: ordinary air density, no tension change for the air.${note}`));
  }
  return delta;
}

/**
 * What the surface asks for, before any limit — RELATIVE to what the starting
 * tension was for. A tension the player already uses on clay must not be
 * lowered again because the event is on clay, so with a history anchor the
 * step only applies when the event's surface differs from their usual one.
 * Without a history the starting point belongs to no surface, and clay lowers it.
 */
function surfaceStep(e: EventFacts, usualRaw: string | undefined, anchoredToHistory: boolean, reasons: Reason[]): number {
  const event = surfaceKind(e.surface);
  if (!event) {
    reasons.push(
      reason("surface_unknown", {}, "The surface is not recorded, or is one there is no rule for, so nothing was adjusted for it."),
    );
    return 0;
  }
  const usual = surfaceKind(usualRaw);

  if (event === "clay") {
    if (anchoredToHistory && usual === "clay") {
      reasons.push(reason("surface_same_as_usual", { surface: event }, "Clay is your preferred surface, so your usual tension already suits it."));
      return 0;
    }
    if (anchoredToHistory && !usual) {
      reasons.push(
        reason(
          "surface_usual_unknown",
          { stepKg: SURFACE_STEP_KG },
          `Clay is slower, and players used to a faster court often go about ${SURFACE_STEP_KG} kg lower. Your profile does not say which surface you prefer, so nothing was changed — add it to get this step.`,
        ),
      );
      return 0;
    }
    reasons.push(
      reason(
        "surface_clay_slower",
        { deltaKg: -SURFACE_STEP_KG, absKg: SURFACE_STEP_KG },
        `Clay takes more speed off the ball, so a little more help from the strings makes sense — a reason for about ${SURFACE_STEP_KG} kg less. The direction is well supported; the exact size is a rule of thumb.`,
      ),
    );
    return -SURFACE_STEP_KG;
  }

  if (anchoredToHistory && usual === "clay") {
    reasons.push(
      reason(
        "surface_faster_than_clay",
        { deltaKg: SURFACE_STEP_KG, absKg: SURFACE_STEP_KG, surface: event },
        `You prefer clay and this court is faster — a reason for about ${SURFACE_STEP_KG} kg more for control. The direction is well supported; the exact size is a rule of thumb.`,
      ),
    );
    return SURFACE_STEP_KG;
  }
  if (anchoredToHistory && usual === event) {
    reasons.push(reason("surface_same_as_usual", { surface: event }, "This is your preferred surface, so your usual tension already suits it."));
    return 0;
  }
  reasons.push(
    reason("surface_no_rule", { surface: event }, "There is no reliable published figure for changing tension on this surface, so nothing was adjusted for it."),
  );
  return 0;
}

export interface VenueContext {
  usualSurface?: string;
  anchoredToHistory: boolean;
  breaker: boolean;
  comfort: boolean;
  ageBand?: AgeBand;
  /** The tension before the event is considered. */
  centreKg: number;
  bandMidpointKg: number;
}

export interface VenueStep {
  deltaKg: number;
  /** The surface rule contributed: lowers confidence. */
  usedSurfaceRule: boolean;
  reasons: Reason[];
}

export function venueStep(e: EventFacts, ctx: VenueContext): VenueStep {
  const reasons: Reason[] = [];
  const air = airStep(e, reasons);
  const surface = surfaceStep(e, ctx.usualSurface, ctx.anchoredToHistory, reasons);

  const raw = air + surface;
  let delta = clamp(raw, -MAX_VENUE_DELTA_KG, MAX_VENUE_DELTA_KG);
  if (delta !== raw) {
    reasons.push(
      reason(
        "venue_capped",
        { maxKg: MAX_VENUE_DELTA_KG, askedKg: Math.abs(raw) },
        `Air and surface point the same way (${Math.abs(raw)} kg together). Effects like these do not simply add up, so the change is capped at ${MAX_VENUE_DELTA_KG} kg.`,
      ),
    );
  }

  if (air !== 0 && surface !== 0 && raw === 0) {
    reasons.push(reason("venue_cancel_out", {}, "The air and the surface pull in opposite directions here and cancel out."));
  }

  // HARD LINE: a frequent breaker is never answered with a higher tension,
  // whatever the venue would otherwise ask for.
  if (delta > 0 && ctx.breaker) {
    delta = 0;
    reasons.push(
      reason(
        "venue_breaker_hold",
        {},
        "These conditions would usually mean a slightly higher tension. You break strings often, so the tension stays where it is — a thicker or more durable string comes first.",
      ),
    );
  }

  // HARD LINE: juniors and comfort. The rest of the engine keeps them out of
  // the upper half of the frame's range; an event must not undo that. An
  // unknown age is treated as a junior's — most users here are.
  const guarded = ctx.comfort || ctx.ageBand !== "adult";
  if (delta > 0 && guarded) {
    const room = Math.max(0, Math.floor((ctx.bandMidpointKg - ctx.centreKg) * 2) / 2);
    if (delta > room) {
      delta = room;
      reasons.push(
        reason(
          "venue_lower_half_hold",
          { midpointKg: ctx.bandMidpointKg },
          `Raising the tension stops at the middle of the frame's range (${ctx.bandMidpointKg} kg): for a junior, or when comfort comes first, a firmer string bed is not worth the extra control.`,
        ),
      );
    }
    if (delta > 0) {
      reasons.push(
        reason(
          "venue_comfort_note",
          {},
          "This raises the tension for the event. If the racket feels harsh on the arm, go back to your normal tension.",
        ),
      );
    }
  }

  return { deltaKg: delta, usedSurfaceRule: surface !== 0, reasons };
}
