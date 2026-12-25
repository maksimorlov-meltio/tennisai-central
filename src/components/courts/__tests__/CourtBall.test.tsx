// The ball over the court: the seam it is drawn with, which way it turns, how
// it flies, and what happens for someone who asked for less motion.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { CourtBackdrop, COURT } from "@/components/courts/CourtBackdrop";
import { seamPoint, shading, spinForward, type Point } from "@/components/courts/ball";
import { BALL_RADIUS, BOUNCE } from "@/components/courts/flight";
import {
  PHASES,
  RACKET,
  RALLIES,
  SPIN_RATE,
  ballScale,
  rallyFlights,
  rallyKeyframes,
  rallyTimeline,
  shadowLook,
  shadowOffset,
  type RallyName,
} from "@/components/courts/rally";

const realMatchMedia = window.matchMedia;

function preferReducedMotion() {
  window.matchMedia = ((query: string) => ({
    ...realMatchMedia(query),
    matches: query.includes("prefers-reduced-motion"),
  })) as typeof window.matchMedia;
}

function setVisibility(state: "visible" | "hidden") {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  // jsdom has no canvas; the drawing is checked in a real browser.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.matchMedia = realMatchMedia;
});

const ball = (root: HTMLElement) => root.querySelector("[data-court-ball]") as HTMLElement | null;
const css = (root: HTMLElement) => ball(root)?.querySelector("style")?.textContent ?? "";
const names = Object.keys(RALLIES) as RallyName[];

describe("the ball over the court", () => {
  it.each(["hero", "auth"] as const)("flies on the %s backdrop, spinning, with its shadow", (layout) => {
    const { container } = render(<CourtBackdrop layout={layout} />);

    expect(ball(container)).toHaveAttribute("data-ball-motion", "rally");
    expect(ball(container)?.querySelector("[data-ball-shadow]")).not.toBeNull();
    expect(ball(container)?.querySelector("[data-ball-strip]")).not.toBeNull();
    for (const part of ["ball", "shadow", "strip", "heading"]) {
      expect(css(container)).toContain(`animation:ball-${layout}-${part} `);
    }
  });

  it("is not on the closing band", () => {
    const { container } = render(<CourtBackdrop layout="band" />);
    expect(ball(container)).toBeNull();
  });

  it("lies still on the court, with no animation at all, when reduced motion is asked for", () => {
    preferReducedMotion();
    for (const layout of ["hero", "auth"] as const) {
      const { container } = render(<CourtBackdrop layout={layout} />);
      expect(ball(container)).toHaveAttribute("data-ball-motion", "still");
      expect(css(container)).not.toMatch(/animation|@keyframes/);
      // Still placed on the court, with its shadow, rather than piled in the centre.
      expect(css(container)).toMatch(/\[data-ball="ball"\]\{transform:translate3d\([^}]*opacity:1/);
      expect(css(container)).toMatch(/\[data-ball="shadow"\]\{transform:translate3d\([^}]*opacity:1/);
      cleanup();
    }
  });

  it("stops while the tab is hidden and carries on when it is back", () => {
    const { container } = render(<CourtBackdrop layout="hero" />);
    expect(css(container)).not.toContain("paused");

    setVisibility("hidden");
    expect(css(container)).toContain("animation-play-state:paused");

    setVisibility("visible");
    expect(css(container)).not.toContain("paused");
  });
});

describe("the seam", () => {
  const around = Array.from({ length: 360 }, (_, i) => (i / 360) * 2 * Math.PI);

  it("is one closed curve lying on the sphere", () => {
    for (const t of around) expect(Math.hypot(...seamPoint(t))).toBeCloseTo(1, 9);
    seamPoint(2 * Math.PI).forEach((v, i) => expect(v).toBeCloseTo(seamPoint(0)[i], 9));
  });

  it("has the two lobes of a tennis ball: over one pole and back, twice", () => {
    const heights = around.map((t) => seamPoint(t)[2]);
    expect(Math.max(...heights)).toBeGreaterThan(0.85);
    expect(Math.min(...heights)).toBeLessThan(-0.85);
    const crossings = heights.filter((z, i) => z > 0 !== heights[(i + 1) % heights.length] > 0);
    expect(crossings).toHaveLength(4);
  });

  it("is lit from the lamp side and shaded away from it", () => {
    expect(shading([0, 0.6, 0.8]).dark).toBeLessThan(shading([0, -0.6, 0.8]).dark);
    expect(shading([0, -1, 0]).dark).toBeGreaterThan(0.6);
  });
});

describe("spin", () => {
  // In ball space +Y is the way the ball travels and +Z faces the viewer.
  const facing: Point = [0, 0, 1];

  it("carries the top of a topspin ball forward, along its travel", () => {
    expect(SPIN_RATE.top.before).toBeGreaterThan(0);
    const [x, y] = spinForward(facing, 0.2);
    expect(x).toBeCloseTo(0);
    expect(y).toBeGreaterThan(0);
  });

  it("runs a slice the other way until it bounces", () => {
    expect(SPIN_RATE.slice.before).toBeLessThan(0);
    expect(spinForward(facing, -0.2)[1]).toBeLessThan(0);
    expect(SPIN_RATE.slice.after).toBeGreaterThan(0);
  });

  it.each(names)("%s steps the views in order, and faster after a topspin bounce", (name) => {
    const { poses, spin } = rallyTimeline(RALLIES[name]);
    const bounce = poses.find((p) => p.squash)!.time;
    const rate = (from: number, to: number) => {
      const seen = spin.filter((s) => s.time >= from && s.time < to);
      const turned = seen
        .slice(1)
        .reduce((sum, s, i) => sum + ((s.phase - seen[i].phase + PHASES) % PHASES), 0);
      return turned / PHASES / (seen.at(-1)!.time - seen[0].time);
    };
    expect(rate(0, bounce)).toBeCloseTo(SPIN_RATE.top.before, 0);
    expect(rate(bounce, bounce + 0.4)).toBeCloseTo(SPIN_RATE.top.after, 0);
  });

  it.each(names)("%s points the spin axis square to the direction of travel", (name) => {
    const { poses } = rallyTimeline(RALLIES[name]);
    poses.slice(1).forEach((b, i) => {
      const a = poses[i];
      if (!b.visible || a.shot !== b.shot) return;
      const heading = (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI;
      const off = ((heading - b.heading + 540) % 360) - 180;
      expect(Math.abs(off)).toBeLessThan(3);
    });
  });
});

describe("the flight", () => {
  it.each(names)("%s lands every shot inside the singles court, where it was aimed", (name) => {
    rallyFlights(RALLIES[name]).forEach(({ before }, i) => {
      const [x, y, z] = before.at(-1)!.p;
      const [tx, ty] = RALLIES[name].shots[i].bounce;
      expect(Math.hypot(x - tx, y - ty)).toBeLessThan(1);
      expect(z).toBeCloseTo(BALL_RADIUS, 0);
      expect(Math.abs(x)).toBeLessThan(COURT.halfSingles);
      expect(Math.abs(y)).toBeLessThan(COURT.halfLength);
    });
  });

  it.each(names)("%s clears the net and travels at a groundstroke's speed", (name) => {
    for (const { before } of rallyFlights(RALLIES[name])) {
      const side = Math.sign(before[0].p[1]);
      const atNet = before.find((s) => Math.sign(s.p[1]) !== side)!;
      expect(atNet.p[2]).toBeGreaterThan(91.4 + BALL_RADIUS);
      expect(atNet.p[2]).toBeLessThan(250);
      const pace = Math.hypot(...before[0].v);
      expect(pace).toBeGreaterThan(1800); // cm a second
      expect(pace).toBeLessThan(3500);
      // Drag: it is slower by the time it lands than off the racket.
      expect(Math.hypot(...before.at(-1)!.v)).toBeLessThan(pace * 0.85);
    }
  });

  it.each(names)("%s loses pace and height at the bounce", (name) => {
    rallyFlights(RALLIES[name]).forEach(({ before, after }, i) => {
      const spin = RALLIES[name].shots[i].spin;
      const [vx, vy, vz] = before.at(-1)!.v;
      const out = after[0].v;
      expect(out[2]).toBeCloseTo(-vz * BOUNCE[spin].up);
      expect(Math.hypot(out[0], out[1])).toBeCloseTo(Math.hypot(vx, vy) * BOUNCE[spin].along);
      const apex = (path: typeof before) => Math.max(...path.map((s) => s.p[2]));
      expect(apex(after)).toBeLessThan(apex(before));
    });
  });

  it.each(names)("%s starts each shot where the last one was met, far from the net", (name) => {
    const flights = rallyFlights(RALLIES[name]);
    flights.slice(1).forEach(({ before }, i) => {
      expect(before[0].p).toEqual(flights[i].after.at(-1)!.p);
      expect(Math.abs(before[0].p[1])).toBeGreaterThanOrEqual(RACKET.far);
      expect(before[0].p[2]).toBeGreaterThan(0);
    });
  });
});

describe("the shadow", () => {
  const length = (z: number) => Math.hypot(...shadowOffset(z));

  it("slides further from the ball the higher the ball is", () => {
    const heights = [BALL_RADIUS, 50, 100, 160, 240];
    heights.slice(1).forEach((z, i) => expect(length(z)).toBeGreaterThan(length(heights[i])));
    expect(length(BALL_RADIUS)).toBeLessThan(10); // touching, at the bounce
  });

  it("falls away from the lamp, the way the net's shadow does", () => {
    const [x, y] = shadowOffset(100);
    expect(y / x).toBeCloseTo(120 / 36, 1);
  });

  it("grows, softens and fades with height, while the ball grows", () => {
    const low = shadowLook(BALL_RADIUS);
    const high = shadowLook(180);
    expect(high.scale).toBeGreaterThan(low.scale);
    expect(high.core).toBeLessThan(low.core);
    expect(high.soft).toBeGreaterThan(low.soft);
    expect(ballScale(180)).toBeGreaterThan(ballScale(BALL_RADIUS));
  });
});

describe("the loop", () => {
  it.each(names)("%s animates only transform and opacity", (name) => {
    const declarations = [...rallyKeyframes(name).matchAll(/[{;]([a-z-]+):/g)].map((m) => m[1]);
    expect(declarations.length).toBeGreaterThan(0);
    expect(new Set(declarations)).toEqual(new Set(["transform", "opacity"]));
  });

  it.each(names)("%s runs forward, meets the court once a shot, and rests", (name) => {
    const { poses, loop } = rallyTimeline(RALLIES[name]);
    expect(poses[0].time).toBe(0);
    expect(poses.at(-1)!.time).toBe(loop);
    expect(poses.at(-1)!.visible).toBe(false);
    poses.slice(1).forEach((p, i) => expect(p.time).toBeGreaterThan(poses[i].time));
    expect(poses.filter((p) => p.squash)).toHaveLength(RALLIES[name].shots.length);
  });
});
