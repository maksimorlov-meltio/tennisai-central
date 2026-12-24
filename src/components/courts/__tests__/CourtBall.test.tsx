// The ball over the court: where it appears, what it is allowed to animate, and
// what happens for someone who asked for less motion.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { CourtBackdrop, COURT } from "@/components/courts/CourtBackdrop";
import { RALLIES, rallyKeyframes, rallyPoses } from "@/components/courts/rally";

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.matchMedia = realMatchMedia;
});

const ball = (root: HTMLElement) => root.querySelector("[data-court-ball]") as HTMLElement | null;
const css = (root: HTMLElement) => ball(root)?.querySelector("style")?.textContent ?? "";

describe("the ball over the court", () => {
  it.each(["hero", "auth"] as const)("flies on the %s backdrop, with its shadow", (layout) => {
    const { container } = render(<CourtBackdrop layout={layout} />);

    expect(ball(container)).toHaveAttribute("data-ball-motion", "rally");
    expect(ball(container)?.querySelector("[data-ball-shadow]")).not.toBeNull();
    expect(css(container)).toContain(`animation:ball-${layout}-ground`);
  });

  it("is not on the closing band", () => {
    const { container } = render(<CourtBackdrop layout="band" />);
    expect(ball(container)).toBeNull();
  });

  it("lies still, with no animation at all, when reduced motion is asked for", () => {
    preferReducedMotion();
    for (const layout of ["hero", "auth"] as const) {
      const { container } = render(<CourtBackdrop layout={layout} />);
      expect(ball(container)).toHaveAttribute("data-ball-motion", "still");
      expect(css(container)).not.toMatch(/animation|@keyframes/);
      // Still placed on the court, rather than piled in its centre.
      expect(css(container)).toContain("transform:translate3d(");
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

describe("the rally", () => {
  const names = Object.keys(RALLIES) as (keyof typeof RALLIES)[];

  it.each(names)("%s animates only transform and opacity", (name) => {
    const declarations = [...rallyKeyframes(name).matchAll(/[{;]([a-z-]+):/g)].map((m) => m[1]);
    expect(declarations.length).toBeGreaterThan(0);
    expect(new Set(declarations)).toEqual(new Set(["transform", "opacity"]));
  });

  it.each(names)("%s bounces inside the singles court and crosses the net every shot", (name) => {
    for (const { from, to, bounceY } of RALLIES[name].shots) {
      const share = (bounceY - from[1]) / (to[1] - from[1]);
      const bounceX = from[0] + (to[0] - from[0]) * share;
      expect(Math.abs(bounceX)).toBeLessThanOrEqual(COURT.halfSingles);
      expect(Math.abs(bounceY)).toBeLessThan(COURT.halfLength);
      expect(Math.sign(from[1])).toBe(-Math.sign(to[1]));
    }
  });

  it.each(names)("%s is one forward-running loop with a bounce in each shot", (name) => {
    const poses = rallyPoses(RALLIES[name]);
    expect(poses[0].at).toBe(0);
    expect(poses[poses.length - 1].at).toBe(1);
    poses.slice(1).forEach((p, i) => expect(p.at).toBeGreaterThan(poses[i].at));
    expect(poses.filter((p) => p.visible && Math.abs(p.z) < 1e-9)).toHaveLength(RALLIES[name].shots.length);
  });
});
