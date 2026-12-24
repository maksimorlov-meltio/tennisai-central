import { useEffect, useId, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { cn } from "@/lib/utils";
import { RALLIES, groundTransform, liftTransform, rallyKeyframes, shadowStyle } from "./rally";

/** True while the tab is in the background. */
function useTabHidden() {
  const [hidden, setHidden] = useState(() => document.visibilityState === "hidden");
  useEffect(() => {
    const onChange = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return hidden;
}

/** A vector ball: optic yellow, the seam, shaded away from the floodlight. */
function Ball() {
  const shade = `ball-shade-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="-50 -50 100 100" className="block h-full w-full">
      <defs>
        <radialGradient id={shade} cx="0.66" cy="0.3" r="0.8">
          <stop offset="0" stopColor="hsl(var(--court-lamp))" />
          <stop offset="0.35" stopColor="hsl(var(--tennis-ball))" />
          <stop offset="1" stopColor="hsl(var(--tennis-ball-shade))" />
        </radialGradient>
      </defs>
      <circle r="49" fill={`url(#${shade})`} />
      <g fill="none" stroke="hsl(var(--court-text))" strokeWidth="6" strokeLinecap="round" opacity="0.92">
        <path d="M -44 -22 C -8 -20 8 8 -10 47" />
        <path d="M 44 22 C 8 20 -8 -8 10 -47" />
      </g>
    </svg>
  );
}

/**
 * The ball over a court. `className` is the court's own placement, so the box
 * here lies exactly on the drawn court, turned with it.
 */
export function CourtBall({
  layout,
  className,
}: {
  layout: "hero" | "auth";
  className?: string;
}) {
  const still = usePrefersReducedMotion();
  const hidden = useTabHidden();
  const rest = RALLIES[layout].rest;
  const phone = layout === "auth" ? RALLIES.authPhone : null;

  // The resting pose is plain CSS, so it is also what shows with no animation.
  const at = (name: string, ground: [number, number], seconds: number) => {
    const s = shadowStyle(0.45);
    const run = (part: string) =>
      still ? "" : `animation:ball-${name}-${part} ${seconds}s linear infinite;`;
    const root = `[data-court-ball="${layout}"]`;
    return (
      `${root} [data-ball-ground]{transform:${groundTransform(...ground)};${run("ground")}}` +
      `${root} [data-ball-lift]{transform:${liftTransform(0.45)};${run("lift")}}` +
      `${root} [data-ball-shadow]{transform:${s.transform};opacity:${s.opacity};${run("shadow")}}`
    );
  };

  let css = at(layout, rest, RALLIES[layout].loop);
  if (phone) css += `@media (max-width:639px){${at("authPhone", phone.rest, phone.loop)}}`;
  if (!still) {
    css += rallyKeyframes(layout) + (phone ? rallyKeyframes("authPhone") : "");
    if (hidden) css += `[data-court-ball] *{animation-play-state:paused!important}`;
  }

  // A real ball is under 7 cm; drawn about five times that, or it is a speck.
  const size = "absolute left-1/2 top-1/2 aspect-square w-[2.8%] min-w-[13px] -translate-x-1/2 -translate-y-1/2";

  return (
    <div
      data-court-ball={layout}
      data-ball-motion={still ? "still" : "rally"}
      className={cn("absolute aspect-[1320/2400]", className)}
    >
      <style>{css}</style>
      <div data-ball-ground="" className="absolute inset-0 will-change-transform">
        {/* The shadow stays on the surface, a touch below the ball's centre. */}
        <div className={cn(size, "mt-[0.7%]")}>
          <div
            data-ball-shadow=""
            className="h-full w-full rounded-full bg-[radial-gradient(closest-side,hsl(var(--court-net))_72%,hsl(var(--court-net)/0))]"
          />
        </div>
        {/* A court-wide square centred on the ground point, turned back upright
            so that "higher" is always up the screen. */}
        <div className="absolute left-0 top-1/2 -mt-[50%] aspect-square w-full [transform:rotate(calc(-1*var(--court-rot)))]">
          <div data-ball-lift="" className="absolute inset-0 will-change-transform">
            <div className={size}>
              <Ball />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
