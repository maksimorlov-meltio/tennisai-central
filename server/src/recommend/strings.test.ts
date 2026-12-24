// ============================================================================
// Unit tests — strings recommendation engine.
//
// Each case is one rule from docs/recommendations.md. The assertions are on
// the recommendation AND on the reason code that explains it: a rule that
// fires without saying so is a rule the player cannot check.
// ============================================================================

import { describe, it, expect } from "vitest";
import { recommendStrings, BREAKER_HOURS, DEFAULT_BAND_KG } from "./strings";
import {
  stringsInput,
  CATALOGUE_STRINGS,
  PRO_STAFF_97,
  DENSE_18x20,
  STIFF_FRAME,
  UNLINKED_RACKET,
  P1_HISTORY,
  BREAKER_HISTORY,
  ADULT_ADVANCED,
  JUNIOR_U14,
  PAIN_MENTIONED,
  UNKNOWN_PROFILE,
  HOT_THIN_PHYSICS,
  COLD_HEAVY_PHYSICS,
} from "./__fixtures__/strings";
import type { StringsInput } from "./strings";

const codes = (r: { reasons: { code: string }[] }) => r.reasons.map((x) => x.code);
const allText = (r: { reasons: { textEn: string }[]; cautions: { textEn: string }[]; material: { why: string }; alternatives: { why: string }[] }) =>
  [...r.reasons.map((x) => x.textEn), ...r.cautions.map((x) => x.textEn), r.material.why, ...r.alternatives.map((a) => a.why)].join(" ");

describe("recommendStrings — junior / comfort", () => {
  it("steers a U14 to a multifilament at the lower half of the frame's band, 1.30 gauge", () => {
    const r = recommendStrings(stringsInput({ profile: JUNIOR_U14 }));
    expect(r.material.material).toBe("multifilament");
    expect(r.gauge.mm).toBe(1.3);
    // Band 23–27: lower-half centre is 24, +0.5 for the open 16×19 → 24.5 → [24, 25].
    expect(r.tension.mainsKg).toEqual([24, 25]);
    expect(r.tension.mainsKg[1]).toBeLessThanOrEqual(25);
    expect(codes(r)).toContain("junior_comfort");
    expect(codes(r)).toContain("tension_lower_half");
    // A U14 is not offered a co-poly alternative.
    expect(r.alternatives.map((a) => a.material)).not.toContain("co_polyester");
  });

  it("treats a declared arm-comfort request like a comfort profile and picks only comfort-rated multis", () => {
    const r = recommendStrings(stringsInput({ prefs: { wantsArmComfort: true } }));
    expect(r.material.material).toBe("multifilament");
    expect(codes(r)).toContain("comfort_requested");
    for (const id of r.pickFromCatalogue.productIds) {
      const s = CATALOGUE_STRINGS.find((c) => c.id === id)!;
      expect(s.material).toBe("multifilament");
      expect(s.comfort).toBeGreaterThanOrEqual(7);
    }
    expect(r.pickFromCatalogue.productIds.length).toBeGreaterThan(0);
  });

  it("brings a junior last strung in the upper half of the band down to its midpoint, anchor or not", () => {
    // Band 23–27, last job at 27 kg. Anchor 27 → −0.5 comfort = 26.5, still above the 25 midpoint → capped at 25 → [24.5, 25.5].
    const r = recommendStrings(
      stringsInput({ profile: JUNIOR_U14, history: [{ strungAt: "2026-08-01T00:00:00.000Z", tensionMainsKg: 27, mainsName: "Something stiff" }] }),
    );
    expect(codes(r)).toContain("anchor_history");
    expect(codes(r)).toContain("tension_capped_lower_half");
    expect(r.tension.mainsKg[1]).toBeLessThanOrEqual(25.5);
    expect(r.tension.mainsKg).toEqual([24.5, 25.5]);
  });

  it("offers a hybrid when comfort and spin are both wanted, instead of a full poly bed", () => {
    const r = recommendStrings(stringsInput({ prefs: { wantsArmComfort: true, wantsMoreSpin: true } }));
    expect(r.material.material).toBe("multifilament");
    expect(r.hybrid).toBeDefined();
    expect(r.hybrid!.mains).toMatch(/co-polyester/);
    expect(codes(r)).toContain("spin_with_comfort");
  });
});

describe("recommendStrings — frequent breaker", () => {
  it("answers a declared breaker with a thicker gauge and a durable co-poly, never a higher tension", () => {
    const r = recommendStrings(stringsInput({ history: P1_HISTORY, prefs: { breaksOften: true } }));
    expect(r.material.material).toBe("co_polyester");
    expect(r.gauge.mm).toBe(1.3);
    expect(codes(r)).toContain("breaker_declared");
    expect(codes(r)).toContain("gauge_thicker_for_breaks");
    expect(codes(r)).toContain("breaker_no_tension_increase");
    // Anchored to the 22.5 kg last job (clamped to 23) — the top of the window must not exceed it by more than the half-kilo window.
    const last = P1_HISTORY[P1_HISTORY.length - 1].tensionMainsKg;
    expect(r.tension.mainsKg[0]).toBeLessThanOrEqual(Math.max(last, PRO_STAFF_97.bandKg![0]));
    // Picks are durability-rated.
    for (const id of r.pickFromCatalogue.productIds) {
      expect(CATALOGUE_STRINGS.find((c) => c.id === id)!.durability).toBeGreaterThanOrEqual(7);
    }
  });

  it("detects a breaker from history alone when breaks average under the threshold", () => {
    const r = recommendStrings(stringsInput({ history: BREAKER_HISTORY }));
    expect(codes(r)).toContain("breaker_history");
    const reason = r.reasons.find((x) => x.code === "breaker_history")!;
    expect(reason.params.avgHours).toBe(7);
    expect(Number(reason.params.avgHours)).toBeLessThan(BREAKER_HOURS);
    expect(r.gauge.mm).toBe(1.3);
    expect(codes(r)).toContain("breaker_no_tension_increase");
  });

  it("does NOT call p1 a breaker — one break at 14 h is above the threshold", () => {
    const r = recommendStrings(stringsInput({ history: P1_HISTORY }));
    expect(codes(r)).not.toContain("breaker_history");
    expect(r.gauge.mm).toBe(1.25);
  });

  it("keeps a breaking junior on a multifilament but thicker, with a durable-mains hybrid", () => {
    const r = recommendStrings(stringsInput({ profile: JUNIOR_U14, prefs: { breaksOften: true } }));
    expect(r.material.material).toBe("multifilament");
    expect(r.gauge.mm).toBe(1.35);
    expect(r.hybrid?.mains).toMatch(/durable co-polyester/);
  });
});

describe("recommendStrings — frame pattern and stiffness", () => {
  it("drops half a kilo for a dense 18×20 and adds half for an open 16×19 (no history)", () => {
    const dense = recommendStrings(stringsInput({ racket: DENSE_18x20 }));
    const open = recommendStrings(stringsInput({ racket: PRO_STAFF_97 }));
    expect(codes(dense)).toContain("pattern_dense");
    expect(codes(open)).toContain("pattern_open");
    // Same band, same profile: the open frame sits a full kilo above the dense one.
    expect(open.tension.mainsKg[0] - dense.tension.mainsKg[0]).toBe(1);
    expect(dense.tension.mainsKg).toEqual([24, 25]); // midpoint 25 − 0.5 → [24, 25]
    expect(open.tension.mainsKg).toEqual([25, 26]); // midpoint 25 + 0.5 → [25, 26]
  });

  it("does not re-apply the pattern rule when a history anchor exists", () => {
    const r = recommendStrings(stringsInput({ racket: DENSE_18x20, history: P1_HISTORY }));
    expect(codes(r)).toContain("anchor_history");
    expect(codes(r)).not.toContain("pattern_dense");
  });

  it("softens for a stiff frame (RA ≥ 68): lower tension, comfort-rated co-poly picks, a hybrid card", () => {
    const r = recommendStrings(stringsInput({ racket: STIFF_FRAME }));
    expect(codes(r)).toContain("frame_stiff");
    expect(codes(r)).toContain("tension_stiff_frame");
    expect(r.hybrid).toBeDefined();
    for (const id of r.pickFromCatalogue.productIds) {
      expect(CATALOGUE_STRINGS.find((c) => c.id === id)!.comfort).toBeGreaterThanOrEqual(6);
    }
    // ALU Power (comfort 3) is not offered against a stiff frame.
    expect(r.pickFromCatalogue.productIds).not.toContain("prod-luxilon-alu-power-125");
  });
});

describe("recommendStrings — conditions at the next tournament", () => {
  const base = stringsInput({ history: P1_HISTORY });

  it("adds tension for hot, thin air", () => {
    const plain = recommendStrings(base);
    const hot = recommendStrings({ ...base, event: { name: "Denver Open", startDate: "2026-09-20T00:00:00.000Z", physics: HOT_THIN_PHYSICS } });
    expect(HOT_THIN_PHYSICS.densityVsReferencePct).toBeLessThan(-3);
    expect(codes(hot)).toContain("conditions_hot_thin");
    expect(hot.tension.mainsKg[0]).toBeGreaterThan(plain.tension.mainsKg[0]);
    const delta = hot.reasons.find((x) => x.code === "conditions_hot_thin")!.params.deltaKg;
    expect([0.5, 1]).toContain(delta);
  });

  it("removes tension for cold, heavy air", () => {
    const plain = recommendStrings(base);
    const cold = recommendStrings({ ...base, event: { name: "Winter Indoor", startDate: "2026-12-01T00:00:00.000Z", physics: COLD_HEAVY_PHYSICS } });
    expect(COLD_HEAVY_PHYSICS.densityVsReferencePct).toBeGreaterThan(3);
    expect(codes(cold)).toContain("conditions_cold_heavy");
    expect(cold.tension.mainsKg[0]).toBeLessThanOrEqual(plain.tension.mainsKg[0]);
    // Clamped by the band floor of 23 → says so.
    expect(codes(cold)).toContain("band_clamped");
  });

  it("says so and changes nothing when the tournament has no physics (no weather, no coordinates)", () => {
    const plain = recommendStrings(base);
    const none = recommendStrings({ ...base, event: { name: "Somewhere", startDate: "2026-10-01T00:00:00.000Z", physics: null } });
    expect(codes(none)).toContain("conditions_unavailable");
    expect(none.tension.mainsKg).toEqual(plain.tension.mainsKg);
  });

  it("says so when the conditions are ordinary", () => {
    const mild = recommendStrings({
      ...base,
      event: { name: "Home Club Open", startDate: "2026-09-20T00:00:00.000Z", physics: { airDensity: 1.2, densityVsReferencePct: 0.4, pressureHPa: 1013, speed: "neutral", bounce: "neutral", drivers: [] } },
    });
    expect(codes(mild)).toContain("conditions_neutral");
  });
});

describe("recommendStrings — band clamping and unknown band", () => {
  it("clamps a history tension above the frame's band back into it and says so", () => {
    const r = recommendStrings(stringsInput({ history: [{ strungAt: "2026-08-01T00:00:00.000Z", tensionMainsKg: 29, mainsName: "Something" }] }));
    expect(r.tension.mainsKg[1]).toBeLessThanOrEqual(27);
    expect(r.tension.mainsKg[0]).toBeGreaterThanOrEqual(23);
    expect(codes(r)).toContain("band_clamped");
  });

  it("falls back to the default band, says so, and reports low confidence when the racket is not linked", () => {
    const r = recommendStrings(stringsInput({ racket: UNLINKED_RACKET, history: P1_HISTORY }));
    expect(codes(r)).toContain("band_unknown");
    expect(r.tension.racketBandKg).toBeNull();
    expect(r.tension.mainsKg[0]).toBeGreaterThanOrEqual(DEFAULT_BAND_KG[0]);
    expect(r.tension.mainsKg[1]).toBeLessThanOrEqual(DEFAULT_BAND_KG[1]);
    expect(r.confidence.level).toBe("low");
    expect(r.confidence.raisedBy).toMatch(/Link your racket/);
  });

  it("copes with no racket at all", () => {
    const r = recommendStrings(stringsInput({ racket: undefined }));
    expect(r.tension.anchoredTo).toBe("default_band");
    expect(codes(r)).toContain("band_unknown");
  });
});

describe("recommendStrings — history, cadence, confidence", () => {
  it("is low confidence with no history and names logging as the way up", () => {
    const r = recommendStrings(stringsInput({ history: [] }));
    expect(r.confidence.level).toBe("low");
    expect(r.confidence.raisedBy).toMatch(/Log your finished string jobs/);
    expect(codes(r)).toContain("history_none");
    expect(r.restringCadence).toBeUndefined();
  });

  it("quotes a cadence from two finished jobs with hours (p1: 14 h and 22 h → 18 h) and is medium confidence", () => {
    const r = recommendStrings(stringsInput({ history: P1_HISTORY }));
    expect(r.restringCadence).toEqual({ hours: 18, basis: "based on your last 2 finished string jobs" });
    expect(codes(r)).toContain("current_setup_hours");
    expect(r.confidence.level).toBe("medium");
    expect(r.confidence.raisedBy).toBe("Log 1 more finished string job with hours played and this becomes high.");
  });

  it("does not quote a cadence from a single finished job", () => {
    const r = recommendStrings(stringsInput({ history: P1_HISTORY.slice(0, 1) }));
    expect(r.restringCadence).toBeUndefined();
  });

  it("reaches high confidence with three finished jobs, a known band and a known level", () => {
    const three = [...P1_HISTORY.slice(0, 2), { ...P1_HISTORY[2], retiredAt: "2026-09-01T00:00:00.000Z", retiredReason: "dead" as const, hoursPlayed: 20 }];
    const r = recommendStrings(stringsInput({ history: three }));
    expect(r.confidence.level).toBe("high");
  });

  it("is low confidence when the level is unknown even with a good history, and says what to add", () => {
    const r = recommendStrings(stringsInput({ profile: UNKNOWN_PROFILE, history: P1_HISTORY }));
    expect(r.confidence.level).toBe("low");
    expect(r.confidence.raisedBy).toMatch(/playing level/);
    expect(codes(r)).toContain("profile_level_unknown");
    // Still a concrete recommendation — "we don't know enough" is not advice.
    expect(r.material.material).toBe("co_polyester");
    expect(r.tension.mainsKg).toHaveLength(2);
    expect(r.pickFromCatalogue.productIds.length).toBeGreaterThan(0);
  });
});

describe("recommendStrings — pain mentioned", () => {
  it("emits exactly one caution, names no condition, and leans to comfort", () => {
    const r = recommendStrings(stringsInput({ profile: PAIN_MENTIONED, history: P1_HISTORY }));
    expect(r.cautions).toHaveLength(1);
    expect(r.cautions[0].code).toBe("seek_qualified_assessment");
    expect(allText(r)).not.toMatch(/elbow|tendin|injur|shoulder|wrist|\bpain\b/i);
    expect(r.material.material).toBe("multifilament");
    expect(codes(r)).toContain("comfort_profile");
  });

  it("emits no caution when nothing is mentioned", () => {
    expect(recommendStrings(stringsInput()).cautions).toEqual([]);
  });
});

describe("recommendStrings — priorities and spin", () => {
  it("spin priority → shaped co-poly picks", () => {
    const r = recommendStrings(stringsInput({ prefs: { wantsMoreSpin: true } }));
    expect(r.material.material).toBe("co_polyester");
    expect(codes(r)).toContain("spin_priority");
    for (const id of r.pickFromCatalogue.productIds) {
      const s = CATALOGUE_STRINGS.find((c) => c.id === id)!;
      expect(s.shape !== "round" || s.spin >= 8).toBe(true);
    }
    // Advanced, no comfort ask, not a breaker → thinner gauge.
    expect(r.gauge.mm).toBe(1.2);
    expect(r.pickFromCatalogue.productIds[0]).toBe("prod-solinco-tour-bite-125");
  });

  it("an aggressive baseliner profile counts as a spin signal without being asked", () => {
    const r = recommendStrings(stringsInput({ profile: { ...ADULT_ADVANCED, styleAggression: 8 } }));
    expect(codes(r)).toContain("spin_priority");
  });

  it("control → co-poly, half a kilo up; power → multifilament, lower half", () => {
    const control = recommendStrings(stringsInput({ prefs: { priority: "control" } }));
    const power = recommendStrings(stringsInput({ prefs: { priority: "power" } }));
    expect(control.material.material).toBe("co_polyester");
    expect(codes(control)).toContain("tension_control");
    expect(power.material.material).toBe("multifilament");
    expect(codes(power)).toContain("tension_lower_half");
    expect(power.tension.mainsKg[0]).toBeLessThan(control.tension.mainsKg[0]);
  });

  it("balanced → soft co-poly with a hybrid card", () => {
    const r = recommendStrings(stringsInput({ prefs: { priority: "balanced" } }));
    expect(r.material.material).toBe("co_polyester");
    expect(r.hybrid).toBeDefined();
    expect(codes(r)).toContain("priority_balanced");
  });
});

describe("recommendStrings — output hygiene", () => {
  it("is deterministic", () => {
    const input = stringsInput({ history: P1_HISTORY, prefs: { wantsMoreSpin: true }, event: { name: "X", startDate: "2026-10-01T00:00:00.000Z", physics: HOT_THIN_PHYSICS } });
    expect(recommendStrings(input)).toEqual(recommendStrings(input));
  });

  it("never returns more than two alternatives, quotes kg only, and crosses equal mains", () => {
    const r = recommendStrings(stringsInput({ history: P1_HISTORY }));
    expect(r.alternatives.length).toBeLessThanOrEqual(2);
    expect(r.tension.crossesKg).toEqual(r.tension.mainsKg);
    expect(r.tension.mainsKg[0]).toBeLessThan(r.tension.mainsKg[1]);
    expect(JSON.stringify(r)).not.toMatch(/lbs|pounds/i);
  });

  it("says the catalogue ratings are estimates whenever it used them", () => {
    const r = recommendStrings(stringsInput({ prefs: { wantsArmComfort: true } }));
    expect(codes(r)).toContain("ratings_are_estimates");
    expect(r.reasons.find((x) => x.code === "ratings_are_estimates")!.textEn).toMatch(/rated, not measured/);
  });

  it("still returns picks when no product matches the gauge, by relaxing the filters", () => {
    const r = recommendStrings(stringsInput({ profile: JUNIOR_U14, prefs: { breaksOften: true } })); // 1.35 mm multi — none in the catalogue
    expect(r.gauge.mm).toBe(1.35);
    expect(r.pickFromCatalogue.productIds.length).toBeGreaterThan(0);
    for (const id of r.pickFromCatalogue.productIds) {
      expect(CATALOGUE_STRINGS.find((c) => c.id === id)!.material).toBe("multifilament");
    }
  });

  it("returns an empty pick list rather than a wrong one when the material is absent from the slice", () => {
    const r = recommendStrings(stringsInput({ prefs: { wantsArmComfort: true }, catalogue: CATALOGUE_STRINGS.filter((s) => s.material !== "multifilament") }));
    expect(r.pickFromCatalogue.productIds).toEqual([]);
  });
});

// ── Venue: the event as a first-class answer ────────────────────────────────
describe("recommendStrings — surface at the event", () => {
  const MILD = { airDensity: 1.2, densityVsReferencePct: 0, pressureHPa: 1013, speed: "neutral" as const, bounce: "neutral" as const, drivers: [] };
  const event = (o: Partial<NonNullable<StringsInput["event"]>> = {}) => ({
    name: "Event", startDate: "2026-10-01T00:00:00.000Z", surface: "Hard", indoorOutdoor: "outdoor", physics: MILD, basis: "forecast" as const, ...o,
  });
  /** Last strung at 25 kg, the middle of the 23–27 band, so neither edge interferes. */
  const AT_25 = [{ strungAt: "2026-08-01T00:00:00.000Z", tensionMainsKg: 25 }];
  const run = (surface: string, preferredSurface: string | undefined, o: Partial<StringsInput> = {}) =>
    recommendStrings(stringsInput({ history: AT_25, profile: { ...ADULT_ADVANCED, preferredSurface }, event: event({ surface }), ...o }));

  it("hard-court player on clay: half a kilo less, said as 'X instead of Y'", () => {
    const r = run("Clay", "hard");
    expect(codes(r)).toContain("surface_clay_slower");
    expect(r.venue).toMatchObject({ headline: "change", eventKg: 24.5, insteadOfKg: 25, comparedWith: "last_job", deltaKg: -0.5, confidence: "low" });
    expect(r.tension.mainsKg).toEqual([24, 25]);
  });

  it("clay player on clay: not lowered a second time", () => {
    const r = run("Clay", "clay");
    expect(codes(r)).toContain("surface_same_as_usual");
    expect(r.venue).toMatchObject({ headline: "keep", eventKg: 25, deltaKg: 0 });
  });

  it.each(["Hard", "Grass"])("clay player on %s: half a kilo more", (surface) => {
    const r = run(surface, "clay");
    expect(codes(r)).toContain("surface_faster_than_clay");
    expect(r.venue).toMatchObject({ headline: "change", eventKg: 25.5, deltaKg: 0.5 });
  });

  it("clay with no preferred surface: gives the direction, changes nothing, names what is missing", () => {
    const r = run("Clay", undefined);
    expect(r.venue!.deltaKg).toBe(0);
    expect(r.reasons.find((x) => x.code === "surface_usual_unknown")!.textEn).toMatch(/Your profile does not say/);
  });

  it("grass from hard: no published size, so no number", () => {
    const r = run("Grass", "hard");
    expect(codes(r)).toContain("surface_no_rule");
    expect(r.venue!.deltaKg).toBe(0);
  });

  it.each(["Unknown", "Carpet", "Artificial grass", ""])("has no rule for surface %j", (surface) => {
    const r = run(surface, "clay");
    expect(codes(r)).toContain("surface_unknown");
    expect(r.venue!.deltaKg).toBe(0);
  });

  it("without a history, clay lowers the starting point and says what it is compared with", () => {
    const r = run("Clay", "clay", { history: [] });
    expect(r.venue).toMatchObject({ headline: "change", eventKg: 25, insteadOfKg: 25.5, comparedWith: "starting_point", deltaKg: -0.5 });
  });

  it("caps air and surface together at one kilo and says so — both directions", () => {
    const cold = run("Clay", "hard", { event: event({ surface: "Clay", physics: { ...MILD, densityVsReferencePct: 9 } }) });
    expect(codes(cold)).toContain("venue_capped");
    expect(cold.venue!.deltaKg).toBe(-1);
    const thin = run("Hard", "clay", { event: event({ physics: HOT_THIN_PHYSICS }) });
    expect(codes(thin)).toContain("venue_capped");
    expect(thin.venue!.deltaKg).toBe(1);
  });

  it("does not claim a cap when nothing was capped, and says when the two cancel out", () => {
    const r = run("Clay", "hard", { event: event({ surface: "Clay", physics: { ...MILD, densityVsReferencePct: -4 } }) });
    expect(codes(r)).toContain("venue_cancel_out");
    expect(codes(r)).not.toContain("venue_capped");
    expect(r.venue).toMatchObject({ headline: "keep", deltaKg: 0 });
  });

  it("NEVER raises a frequent breaker for the venue — declared or from history, with or without a surface step", () => {
    const thin = event({ physics: HOT_THIN_PHYSICS });
    const profile = { ...ADULT_ADVANCED, preferredSurface: "clay" };
    for (const o of [{ history: AT_25, prefs: { breaksOften: true } }, { history: BREAKER_HISTORY }, { history: [], prefs: { breaksOften: true } }]) {
      const without = recommendStrings(stringsInput({ profile, ...o }));
      const r = recommendStrings(stringsInput({ profile, event: thin, ...o }));
      expect(codes(r)).toContain("venue_breaker_hold");
      expect(codes(r)).toContain("gauge_thicker_for_breaks");
      expect(r.venue!.deltaKg).toBe(0);
      expect(r.tension.mainsKg).toEqual(without.tension.mainsKg);
    }
  });

  it("still lowers a breaker for the venue", () => {
    const r = run("Clay", "hard", { prefs: { breaksOften: true } });
    expect(r.venue!.deltaKg).toBe(-0.5);
    expect(codes(r)).not.toContain("venue_breaker_hold");
  });

  it("never lifts a junior, a comfort player or an unknown age above the middle of the range", () => {
    const thin = event({ physics: HOT_THIN_PHYSICS });
    const profiles = [JUNIOR_U14, { ...ADULT_ADVANCED, ageBand: "u16" as const }, { ...ADULT_ADVANCED, ageBand: "u18" as const }, PAIN_MENTIONED, UNKNOWN_PROFILE];
    for (const p of profiles) {
      for (const kg of [23, 24, 25, 26, 27]) {
        const history = [{ strungAt: "2026-08-01T00:00:00.000Z", tensionMainsKg: kg }];
        const profile = { ...p, preferredSurface: "clay" };
        const base = recommendStrings(stringsInput({ profile, history }));
        const r = recommendStrings(stringsInput({ profile, history, event: thin }));
        expect(r.tension.mainsKg[1]).toBeLessThanOrEqual(Math.max(25.5, base.tension.mainsKg[1]));
        if (r.venue!.deltaKg > 0) expect(codes(r)).toContain("venue_comfort_note");
        else expect(codes(r)).toContain("venue_lower_half_hold");
      }
    }
  });

  it("says what the air figure is: a multi-year average is never called a forecast, and an assumed altitude is named", () => {
    const r = run("Hard", "hard", { event: event({ physics: HOT_THIN_PHYSICS, basis: "typical", basedOnYears: 5, altitudeAssumed: true }) });
    const text = r.reasons.find((x) => x.code === "conditions_hot_thin")!.textEn;
    expect(text).toMatch(/too early for a forecast.*average.*5 previous years/);
    expect(text).toMatch(/sea level is assumed/);
    expect(r.venue).toMatchObject({ basis: "typical", basedOnYears: 5, confidence: "low" });
  });

  it("is medium at best, and only with real conditions, no surface step and a sound base", () => {
    expect(run("Hard", "hard", { history: P1_HISTORY }).venue!.confidence).toBe("medium");
    expect(run("Clay", "hard", { history: P1_HISTORY }).venue!.confidence).toBe("low");
    expect(run("Hard", "hard").venue!.confidence).toBe("low");
  });

  it("without conditions data adjusts nothing for the air and claims no basis", () => {
    const r = run("Hard", "hard", { event: event({ physics: null, basis: undefined }) });
    expect(codes(r)).toContain("conditions_unavailable");
    expect(r.venue).toMatchObject({ headline: "keep", eventKg: 25, deltaKg: 0, basis: null, confidence: "low" });
  });

  it("reports no venue movement when the frame's range leaves no room", () => {
    const r = run("Clay", "hard", { history: [{ strungAt: "2026-08-01T00:00:00.000Z", tensionMainsKg: 23 }] });
    expect(r.venue!.deltaKg).toBe(0);
    expect(r.venue!.reasons.map((x) => x.code)).toContain("band_clamped");
  });

  it("has no venue answer without an event", () => {
    expect(recommendStrings(stringsInput({ history: AT_25 })).venue).toBeUndefined();
  });
});
