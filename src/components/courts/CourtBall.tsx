import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { cn } from "@/lib/utils";
import { drawShading, spinPainter, type BallColours } from "./ball";
import {
  PARTS,
  PHASES,
  RALLIES,
  SHADOW_DIRECTION,
  STEPPED,
  poseStyles,
  rallyKeyframes,
  rallyTimeline,
  type RallyName,
} from "./rally";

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

/** Paints the two canvases once, at the size the ball is shown. */
function useBallPictures() {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const light = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = strip.current?.getContext("2d");
    const lit = light.current?.getContext("2d", { willReadFrequently: true });
    if (!ctx || !lit || !strip.current || !light.current || !box.current) return;

    // Room for the ball to grow as it rises without going soft.
    const shown = box.current.offsetWidth * (window.devicePixelRatio || 1) * 1.35;
    const cell = Math.min(112, Math.max(32, Math.round(shown) || 64));
    const css = getComputedStyle(box.current);
    const token = (name: string) => `hsl(${css.getPropertyValue(name).trim()})`;
    const colours: BallColours = {
      felt: token("--tennis-ball"),
      seam: token("--tennis-ball-seam"),
      shade: token("--tennis-ball-shade"),
      light: token("--court-lamp"),
    };

    strip.current.width = cell * PHASES;
    strip.current.height = cell;
    light.current.width = light.current.height = cell;
    drawShading(lit, cell, colours, (colour) => {
      lit.fillStyle = colour;
      lit.fillRect(0, 0, 1, 1);
      const rgb = Array.from(lit.getImageData(0, 0, 1, 1).data.slice(0, 3));
      lit.clearRect(0, 0, 1, 1);
      return rgb;
    });

    // A few views at a time, so a slow phone is never held up by the drawing.
    const paint = spinPainter(ctx, cell, PHASES, colours);
    let next = 0;
    let timer = 0;
    const batch = () => {
      for (const end = Math.min(PHASES, next + 4); next < end; next++) paint(next);
      if (next < PHASES) timer = window.setTimeout(batch);
    };
    batch();
    return () => window.clearTimeout(timer);
  }, []);

  return { box, strip, light };
}

// A real ball is under 7 cm; drawn about five times that, or it is a speck.
const SIZE =
  "absolute left-1/2 top-1/2 aspect-square w-[3%] min-w-[15px] -translate-x-1/2 -translate-y-1/2";
/** The lamp is opposite the way the shadows fall. */
const LAMP_ANGLE = (Math.atan2(-SHADOW_DIRECTION[0], SHADOW_DIRECTION[1]) * 180) / Math.PI;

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
  const { box, strip, light } = useBallPictures();
  const phone: RallyName | null = layout === "auth" ? "authPhone" : null;

  // The resting pose is plain CSS, so it is also what shows with no animation.
  const rulesFor = (name: RallyName) => {
    const [x, y] = RALLIES[name].rest;
    const rest = poseStyles({
      x,
      y,
      z: 0,
      heading: 0,
      tilt: 0,
      phase: 0,
      speed: 0,
      squash: 0,
      visible: true,
    });
    const { loop } = rallyTimeline(RALLIES[name]);
    return PARTS.map((part) => {
      const run = still
        ? ""
        : `animation:ball-${name}-${part} ${loop}s ${STEPPED.includes(part) ? "step-end" : "linear"} infinite;`;
      return `[data-court-ball="${layout}"] [data-ball="${part}"]{${rest[part]};${run}}`;
    }).join("");
  };

  let css = rulesFor(layout);
  if (phone) css += `@media (max-width:639px){${rulesFor(phone)}}`;
  if (!still) {
    css += rallyKeyframes(layout) + (phone ? rallyKeyframes(phone) : "");
    if (hidden) css += `[data-court-ball] *{animation-play-state:paused!important}`;
  }

  return (
    <div
      data-court-ball={layout}
      data-ball-motion={still ? "still" : "rally"}
      className={cn("absolute aspect-[1320/2400]", className)}
    >
      <style>{css}</style>

      {/* The shadow, on the surface. */}
      <div data-ball="shadow" className="absolute inset-0 will-change-transform">
        <div className={SIZE}>
          {/* Drawn out a little along the way the light falls. */}
          <div
            className="h-full w-full"
            style={{ transform: `rotate(${LAMP_ANGLE}deg) scale(0.94,1.2)` }}
          >
            <div data-ball="spread" className="relative h-full w-full">
              <div
                data-ball="soft"
                data-ball-shadow="soft"
                className="absolute -inset-[20%] rounded-full bg-[radial-gradient(closest-side,hsl(var(--court-net))_30%,hsl(var(--court-net)/0.6)_62%,hsl(var(--court-net)/0))]"
              />
              <div
                data-ball="core"
                data-ball-shadow="core"
                className="absolute inset-[4%] rounded-full bg-[radial-gradient(closest-side,hsl(var(--court-net))_68%,hsl(var(--court-net)/0))]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* The ball, over its ground track. */}
      <div data-ball="ball" className="absolute inset-0 will-change-transform">
        <div ref={box} className={SIZE}>
          <div data-ball="body" className="relative h-full w-full">
            {/* What the eye smears behind a fast ball. */}
            <div
              data-ball="trail"
              className="absolute left-[9%] top-1/2 h-full w-[82%] origin-top bg-[radial-gradient(50%_100%_at_50%_0,hsl(var(--tennis-ball)/0.75),hsl(var(--tennis-ball)/0.3)_55%,hsl(var(--tennis-ball)/0))]"
            />
            <div data-ball="squash" className="absolute inset-0">
              <div data-ball="heading" className="absolute inset-0 overflow-hidden">
                <canvas
                  ref={strip}
                  data-ball="strip"
                  data-ball-strip=""
                  className="absolute left-0 top-0 h-full max-w-none"
                  style={{ width: `${PHASES * 100}%` }}
                />
              </div>
              <canvas
                ref={light}
                className="absolute inset-0 h-full w-full"
                style={{ transform: `rotate(${LAMP_ANGLE}deg)` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
