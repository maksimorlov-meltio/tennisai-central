// The rally played over the court backdrop, as data plus the CSS that flies it.
//
// Coordinates are the court's own: centimetres from the centre of the net, the
// same space CourtPlan is drawn in, so a shot that lands "inside the lines" here
// lands inside the drawn lines whatever the crop or the angle. The view is top
// down, so height cannot move the ball across the court: it is shown by the
// ball lifting off its shadow and growing, and the two meeting at the bounce.
//
// Only `transform` and `opacity` are animated.

/** One shot: struck at `from`, bounces once, arrives at `to`. */
export interface Shot {
  from: [number, number];
  to: [number, number];
  /** y of the bounce; x follows from the straight ground track. */
  bounceY: number;
}

export interface Rally {
  shots: Shot[];
  /** Seconds for the whole loop, the rest between points included. */
  loop: number;
  /** Where the ball lies when nothing moves. */
  rest: [number, number];
}

// Hit points are beyond the edge of the crop, so the ball leaves the
// picture and comes back instead of turning round in mid-air.
const CROSS_AND_LINE: Shot[] = [
  { from: [150, 850], to: [-290, -720], bounceY: -470 }, // cross-court
  { from: [-290, -720], to: [-230, 850], bounceY: 420 }, // down the line
  { from: [-230, 850], to: [150, -720], bounceY: -430 }, // cross-court, shorter
];

// The phone sign-in band only shows one side of the court lengthways.
const SIGN_IN_BAND: Shot[] = [
  { from: [260, 960], to: [390, -960], bounceY: -380 },
  { from: [390, -960], to: [190, 960], bounceY: 450 },
  { from: [190, 960], to: [330, -960], bounceY: -420 },
];

export const RALLIES = {
  hero: { shots: CROSS_AND_LINE, loop: 8, rest: [-150, -330] },
  // Quieter and slower behind a form.
  auth: { shots: CROSS_AND_LINE, loop: 13, rest: [-150, -330] },
  authPhone: { shots: SIGN_IN_BAND, loop: 13, rest: [390, 60] },
} satisfies Record<string, Rally>;

/** Share of the loop spent with no ball before the next point starts. */
const BETWEEN_POINTS = 0.09;
/** The racket's moment between two shots, as a share of one shot. */
const CONTACT = 0.1;
/** Ball speed after the bounce, relative to before it. */
const AFTER_BOUNCE = 0.85;
/** Height at which the ball is struck, 1 being the top of the serve-side arc. */
const STRUCK = 0.4;
/** How far a ball at height 1 lifts off its shadow, % of the court's width. */
const LIFT = 9;

export interface Pose {
  /** Position in the loop, 0 to 1. */
  at: number;
  x: number;
  y: number;
  z: number;
  visible: boolean;
}

const STEPS = 12;

/** The loop as a list of poses; CSS interpolates linearly between them. */
export function rallyPoses({ shots }: Rally): Pose[] {
  const play = 1 - BETWEEN_POINTS;
  const each = play / shots.length;
  const poses: Pose[] = [];

  shots.forEach((shot, i) => {
    const [x0, y0] = shot.from;
    const [x1, y1] = shot.to;
    const share = (shot.bounceY - y0) / (y1 - y0); // of the ground track
    const tBounce = share / (share + (1 - share) / AFTER_BOUNCE);
    const start = i * each;
    const flight = each * (1 - CONTACT);
    const pose = (t: number, along: number, z: number) =>
      poses.push({
        at: start + t * flight,
        x: x0 + (x1 - x0) * along,
        y: y0 + (y1 - y0) * along,
        z,
        visible: true,
      });

    // Before the bounce: from racket height, up over the net, down to the court.
    for (let s = 0; s <= STEPS; s++) {
      const u = s / STEPS;
      pose(u * tBounce, u * share, STRUCK * (1 - u) + 2.6 * u * (1 - u));
    }
    // After it: a lower hop back up to the racket.
    for (let s = 1; s <= STEPS; s++) {
      const v = s / STEPS;
      pose(tBounce + v * (1 - tBounce), share + v * (1 - share), STRUCK * v + 1.1 * v * (1 - v));
    }
  });

  const last = poses[poses.length - 1];
  poses.push({ ...last, at: play + 0.001, visible: false }, { ...last, at: 1, visible: false });
  return poses;
}

const pct = (n: number) => `${Math.round(n * 1000) / 1000}%`;

/** Translate the court-sized box so its centre sits on a court point. */
export const groundTransform = (x: number, y: number) =>
  `translate3d(${pct(x / 13.2)},${pct(y / 24)},0)`;

export const liftTransform = (z: number) =>
  `translate3d(0,${pct(-z * LIFT)},0) scale(${(1 + 0.55 * z).toFixed(3)})`;

export const shadowStyle = (z: number) => ({
  transform: `scale(${(1 + 0.4 * z).toFixed(3)})`,
  opacity: +(0.85 - 0.3 * Math.min(z, 1)).toFixed(3),
});

/** `@keyframes ball-<name>-{ground,lift,shadow}` for one rally. */
export function rallyKeyframes(name: keyof typeof RALLIES): string {
  const poses = rallyPoses(RALLIES[name]);
  const frames = (part: string, css: (p: Pose) => string) =>
    `@keyframes ball-${name}-${part}{${poses.map((p) => `${pct(p.at * 100)}{${css(p)}}`).join("")}}`;

  return [
    frames("ground", (p) => `transform:${groundTransform(p.x, p.y)};opacity:${p.visible ? 1 : 0}`),
    frames("lift", (p) => `transform:${liftTransform(p.z)}`),
    frames("shadow", (p) => {
      const s = shadowStyle(p.z);
      return `transform:${s.transform};opacity:${s.opacity}`;
    }),
  ].join("");
}
