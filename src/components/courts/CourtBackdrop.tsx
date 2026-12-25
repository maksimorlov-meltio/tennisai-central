import { cn } from "@/lib/utils";
import { CourtBall } from "./CourtBall";

// ============================================================================
// The court behind the public pages: the landing hero, the closing band and the
// sign-in family. Seen from straight above, at dusk.
//
// DRAWN TO THE ITF PLAN, in centimetres, origin at the centre of the net:
//   length 23.77 m, doubles 10.97 m, singles 8.23 m,
//   service lines 6.40 m from the net, centre mark 10 cm,
//   net posts 0.914 m outside the doubles sidelines.
//
// Nothing is loaded: inline SVG and CSS gradients, coloured by the --court-*
// tokens in index.css. It is decoration (aria-hidden). The court is still; the
// only thing that moves is the ball over it (CourtBall), not on the band.
//
// The court is never shown whole behind text. Each layout places one large,
// turned crop of it, and a scrim in the apron colour keeps the text side clean.
// ============================================================================

export const COURT = {
  halfLength: 1188.5,
  halfDoubles: 548.5,
  halfSingles: 411.5,
  service: 640,
  post: 640, // 548.5 + 91.4
} as const;

const PAINT = "hsl(var(--court-paint))";
const NET = "hsl(var(--court-net))";

/** The court itself, top down, baselines at top and bottom. */
export function CourtPlan({ className }: { className?: string }) {
  const { halfLength: L, halfDoubles: D, halfSingles: S, service: V, post: P } = COURT;
  // Painted lines lie INSIDE the measured court, so each is drawn half a width in.
  const line = 7;
  const base = 12;

  return (
    <svg
      data-court-plan=""
      viewBox="-660 -1200 1320 2400"
      overflow="visible"
      className={cn("block", className)}
      fill="none"
    >
      <rect x={-D} y={-L} width={2 * D} height={2 * L} fill="hsl(var(--court-play))" />

      <g stroke={PAINT} strokeWidth={line}>
        {/* Doubles sidelines */}
        <path d={`M ${-D + line / 2} ${-L} V ${L} M ${D - line / 2} ${-L} V ${L}`} />
        {/* Singles sidelines */}
        <path d={`M ${-S} ${-L} V ${L} M ${S} ${-L} V ${L}`} />
        {/* Service lines and the centre service line */}
        <path d={`M ${-S} ${-V} H ${S} M ${-S} ${V} H ${S} M 0 ${-V} V ${V}`} />
        {/* Baselines, with their centre marks */}
        <path
          strokeWidth={base}
          d={`M ${-D} ${-L + base / 2} H ${D} M ${-D} ${L - base / 2} H ${D}`}
        />
        <path d={`M 0 ${-L} v 22 M 0 ${L} v -22`} />
      </g>

      {/* The low sun throws the net's shadow onto one half. */}
      <path d={`M ${-P} 0 H ${P} l 36 120 H ${-P + 36} Z`} fill={NET} opacity="0.34" />
      {/* Net: dark mesh, white tape, a post at each end. */}
      <rect x={-P} y={-13} width={2 * P} height={26} fill={NET} opacity="0.85" />
      <path d={`M ${-P} -13 H ${P}`} stroke={PAINT} strokeWidth="9" />
      <path d={`M 0 -18 V 15`} stroke={PAINT} strokeWidth="9" />
      <rect x={-P - 16} y={-22} width={32} height={44} fill={NET} />
      <rect x={P - 16} y={-22} width={32} height={44} fill={NET} />
    </svg>
  );
}

export type CourtBackdropLayout = "hero" | "auth" | "band";

// Where the crop sits, per layout. Phone first, then `lg` and up.
const PLACEMENT: Record<CourtBackdropLayout, string> = {
  // Phone: the upper part of the screen is court, the headline sits below it.
  // Desktop: the right-hand half, running off three edges.
  hero:
    "left-[calc(50%-150px)] top-[-205px] w-[400px] rotate-[34deg] [--court-rot:34deg] " +
    "sm:left-[30%] sm:top-[-300px] sm:w-[520px] " +
    "lg:left-[55%] lg:top-[calc(50%-800px)] lg:w-[880px] lg:rotate-[32deg] lg:[--court-rot:32deg]",
  // Phone: a band of court above the form. Desktop: the court lies to the left
  // of the panel and runs under it.
  auth:
    "left-[calc(50%-125px)] top-[-250px] w-[300px] rotate-[78deg] [--court-rot:78deg] " +
    "sm:left-[calc(50%-330px)] sm:top-[-260px] sm:w-[660px] sm:rotate-[36deg] sm:[--court-rot:36deg] " +
    "lg:left-[14%] lg:top-[calc(50%-900px)] lg:w-[820px] lg:rotate-[36deg] lg:[--court-rot:36deg]",
  band:
    "right-[-260px] top-[-500px] w-[520px] rotate-[62deg] [--court-rot:62deg] " +
    "lg:right-[-60px] lg:top-[-720px] lg:w-[760px]",
};

// Keeps the text side of each layout on plain apron colour. On a phone the hero
// and the band need nothing here: their text block carries `court-fade-top`,
// so however short the screen is, the words never climb onto the lines.
const SCRIM: Record<CourtBackdropLayout, string> = {
  hero:
    "lg:bg-[linear-gradient(to_right,hsl(var(--court-apron))_0,hsl(var(--court-apron))_calc(50%-60px),hsl(var(--court-apron)/0)_calc(50%+180px))]",
  auth:
    "bg-[linear-gradient(to_bottom,hsl(var(--court-apron)/0.94)_0,hsl(var(--court-apron)/0.86)_52px,hsl(var(--court-apron)/0)_104px)] " +
    "lg:bg-[linear-gradient(to_top,hsl(var(--court-apron))_0,hsl(var(--court-apron))_18%,hsl(var(--court-apron)/0)_44%),linear-gradient(to_bottom,hsl(var(--court-apron)/0.92)_0,hsl(var(--court-apron)/0.8)_56px,hsl(var(--court-apron)/0)_130px)]",
  band:
    "lg:bg-[linear-gradient(to_right,hsl(var(--court-apron))_0,hsl(var(--court-apron))_max(50%,640px),hsl(var(--court-apron)/0)_calc(max(50%,640px)+180px))]",
};

/**
 * Fills its positioned parent. The parent gives it a size and, for the text on
 * top, the `on-court` class.
 */
export function CourtBackdrop({
  layout,
  className,
}: {
  layout: CourtBackdropLayout;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      data-court-backdrop={layout}
      className={cn("pointer-events-none absolute inset-0 overflow-hidden bg-court-apron", className)}
    >
      <CourtPlan className={cn("absolute h-auto max-w-none", PLACEMENT[layout])} />
      {/* Surface grain goes under the ball, or its dots would be stuck to it. */}
      <div className="court-grain absolute inset-0" />
      {/* Under the light and scrim: where the scrim is solid for text, the ball
          is behind it. */}
      {layout !== "band" && <CourtBall layout={layout} className={PLACEMENT[layout]} />}
      {/* Floodlight from the far corner and the vignette. */}
      <div className="court-light absolute inset-0" />
      <div className={cn("absolute inset-0", SCRIM[layout])} />
    </div>
  );
}
