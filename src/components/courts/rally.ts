// The rally played over the court backdrop: the shots as data, the flight worked
// out from them (flight.ts), and the CSS that plays it back.
//
// Coordinates are the court's own, the same space CourtPlan is drawn in, so a
// shot that lands "inside the lines" here lands inside the drawn lines whatever
// the crop or the angle. The view is straight down: the ball sits over its
// ground track, grows a little as it rises, and its shadow slides away from it
// on the surface, away from the floodlight.
//
// Only `transform` and `opacity` are animated.

import { BALL_RADIUS, stroke, type Flight, type Spin, type State, type Vec3 } from "./flight";

export interface Shot {
  /** Where it lands. */
  bounce: [number, number];
  /** Seconds from the racket to the bounce. */
  time: number;
  spin: Spin;
  /** Degrees the spin axis leans, from a little sidespin. */
  tilt: number;
}

export interface Rally {
  /** Where the first ball of the point is struck: x, y, height. */
  serve: Vec3;
  shots: Shot[];
  /** Playback speed against real life. */
  pace: number;
  /** Seconds with no ball before the next point. */
  pause: number;
  /** Where the ball lies when nothing moves. */
  rest: [number, number];
}

/**
 * How far past the net the next racket meets the ball: out of every crop, or
 * under the words. The far end of the picture is nearer the net than the near
 * end, so the two differ, and the ball is not away for longer than it must be.
 */
export const RACKET = { near: 1300, far: 950 };
/** The last ball of a point is not returned; it runs on out of the picture. */
const AWAY = 1350;

const POINT: Shot[] = [
  { bounce: [-150, -545], time: 0.84, spin: "top", tilt: 12 },
  { bounce: [-150, 590], time: 0.86, spin: "top", tilt: -10 },
  { bounce: [-215, -555], time: 1.02, spin: "slice", tilt: -16 },
  { bounce: [-70, 640], time: 0.8, spin: "top", tilt: 14 },
];

// The phone sign-in band only shows one side of the court lengthways.
const BAND_POINT: Shot[] = [
  { bounce: [300, -560], time: 0.86, spin: "top", tilt: 12 },
  { bounce: [390, 520], time: 0.86, spin: "top", tilt: -10 },
  { bounce: [255, -640], time: 1.0, spin: "slice", tilt: -16 },
  { bounce: [365, 600], time: 0.82, spin: "top", tilt: 14 },
];

export const RALLIES = {
  hero: { serve: [20, 1250, 100], shots: POINT, pace: 0.88, pause: 1.1, rest: [-150, 260] },
  // Slower, with a longer breath between points, behind a form.
  auth: { serve: [20, 1250, 100], shots: POINT, pace: 0.8, pause: 4.5, rest: [-150, 260] },
  authPhone: { serve: [330, 1250, 100], shots: BAND_POINT, pace: 0.8, pause: 4.5, rest: [300, -230] },
} satisfies Record<string, Rally>;

export type RallyName = keyof typeof RALLIES;

/** The point's strokes, each one starting where the last one was met. */
export function rallyFlights({ serve, shots }: Rally): Flight[] {
  let from: Vec3 = serve;
  return shots.map((shot, i) => {
    const flight = stroke(
      from,
      shot.bounce,
      shot.time,
      shot.spin,
      i === shots.length - 1 ? AWAY : shot.bounce[1] > from[1] ? RACKET.near : RACKET.far,
    );
    from = flight.after.at(-1)!.p;
    return flight;
  });
}

// ── Spin ────────────────────────────────────────────────────────────────────
// Turns per second as drawn. A real ball does thirty to fifty, which on a
// screen is either a flat blur or appears to run backwards; these read as fast
// spin. Positive is topspin, the top of the ball going the way the ball goes.
export const SPIN_RATE = {
  top: { before: 4.6, after: 6.4 },
  // A slice arrives with backspin and leaves the court rolling forward, slowly.
  slice: { before: -3.6, after: 2.6 },
};
/** Pre-drawn views in one turn (see ball.ts). */
export const PHASES = 36;

// ── Appearance from height ──────────────────────────────────────────────────
/** Court direction the floodlight throws shadows; the net's shadow agrees. */
export const SHADOW_DIRECTION: [number, number] = [0.287, 0.958];
/** Ground covered by the shadow per unit of height: a lamp about 55° up. */
const THROW = 0.62;

export const ballScale = (z: number) => 1 + Math.max(0, z - BALL_RADIUS) * 0.0018;

export function shadowOffset(z: number): [number, number] {
  // The drawn ball is bigger than life, so even on the ground a sliver shows.
  const d = 5 + THROW * Math.max(0, z - BALL_RADIUS);
  return [SHADOW_DIRECTION[0] * d, SHADOW_DIRECTION[1] * d];
}

/** A tight core that fades with height, and a wide soft one that takes over. */
export function shadowLook(z: number) {
  const h = Math.min(Math.max(0, z - BALL_RADIUS) / 230, 1);
  return {
    scale: 1 + 0.6 * h,
    core: +(0.82 * (1 - h) ** 1.15).toFixed(3),
    soft: +(0.22 + 0.5 * Math.min(1, h * 2) * (1 - 0.35 * h)).toFixed(3),
  };
}

// ── Poses ───────────────────────────────────────────────────────────────────
export interface Pose {
  /** Seconds into the loop, as played. */
  time: number;
  x: number;
  y: number;
  z: number;
  /** CSS rotation that points "up" along the direction of travel, degrees. */
  heading: number;
  tilt: number;
  /** Which of the pre-drawn views of the spinning ball. */
  phase: number;
  /** Ground speed as played, cm per second. */
  speed: number;
  /** 1 for the instant the ball is on the court. */
  squash: number;
  visible: boolean;
  /** Opacity while visible: the point's first ball comes in, it does not pop. */
  fade: number;
  shot: number;
}

const SAMPLE = 1 / 30;
const FADE_IN = 0.16;

export interface Timeline {
  poses: Pose[];
  /** The spinning views at sixty a second, finer than the poses. */
  spin: { time: number; phase: number }[];
  /** Seconds. */
  loop: number;
}

const cache = new Map<Rally, Timeline>();

export function rallyTimeline(rally: Rally): Timeline {
  const known = cache.get(rally);
  if (known) return known;

  const { pace, pause, shots } = rally;
  const flights = rallyFlights(rally);
  const poses: Pose[] = [];
  const spin: Timeline["spin"] = [];
  let start = 0; // seconds as played
  let turns = 0;

  flights.forEach(({ before, after }, i) => {
    const { spin: kind, tilt } = shots[i];
    const path = [...before, ...after.slice(1)];
    const bounceAt = before.at(-1)!.t;
    const end = path.at(-1)!.t;
    const at = (t: number): State => path[Math.min(path.length - 1, Math.round(t * 480))];
    const rate = SPIN_RATE[kind];
    const turnsAt = (t: number) =>
      turns + (rate.before * Math.min(t, bounceAt) + rate.after * Math.max(0, t - bounceAt)) / pace;
    const phaseAt = (t: number) => ((Math.floor(turnsAt(t) * PHASES) % PHASES) + PHASES) % PHASES;

    // Evenly spaced poses, plus the bounce itself and a moment either side.
    const squashFor = 0.022 * pace;
    const times = [0, bounceAt - squashFor, bounceAt, bounceAt + squashFor, end];
    for (let t = SAMPLE * pace; t < end; t += SAMPLE * pace) {
      if (Math.abs(t - bounceAt) > squashFor * 1.2 && end - t > 0.008) times.push(t);
    }
    times.sort((a, b) => a - b);

    for (const t of times) {
      if (i > 0 && t === 0) continue; // the last shot already ends on this instant
      const { p, v } = t === bounceAt ? before.at(-1)! : at(t);
      poses.push({
        time: start + t / pace,
        x: p[0],
        y: p[1],
        z: t === bounceAt ? BALL_RADIUS : p[2],
        heading: (Math.atan2(v[0], -v[1]) * 180) / Math.PI,
        tilt,
        phase: phaseAt(t),
        speed: Math.hypot(v[0], v[1]) * pace,
        squash: t === bounceAt ? 1 : 0,
        visible: true,
        fade: Math.min(1, (start + t / pace) / FADE_IN),
        shot: i,
      });
    }
    for (let t = 0; t < end; t += pace / 60) spin.push({ time: start + t / pace, phase: phaseAt(t) });

    turns = turnsAt(end);
    start += end / pace;
  });

  const loop = Math.round((start + pause) * 100) / 100;
  const last = poses[poses.length - 1];
  poses.push(
    { ...last, time: start + 0.005, visible: false, speed: 0 },
    { ...last, time: loop, visible: false, speed: 0 },
  );
  const timeline = { poses, spin, loop };
  cache.set(rally, timeline);
  return timeline;
}

// ── CSS ─────────────────────────────────────────────────────────────────────
const num = (n: number) => Math.round(n * 1000) / 1000;
const pct = (n: number) => `${num(n)}%`;

/** Translate a court-sized box so its centre sits on a court point. */
export const groundTransform = (x: number, y: number) =>
  `translate3d(${pct(x / 13.2)},${pct(y / 24)},0)`;

export const shadowTransform = (x: number, y: number, z: number) => {
  const [dx, dy] = shadowOffset(z);
  return groundTransform(x + dx, y + dy);
};

/** The ball's styles for one pose, one entry per moving element. */
export function poseStyles(p: Omit<Pose, "time" | "shot" | "fade"> & { fade?: number }) {
  const shadow = shadowLook(p.z);
  const along = p.heading + p.tilt;
  const streak = Math.min(p.speed / 1500, 1);
  const alpha = p.visible ? num(p.fade ?? 1) : 0;
  return {
    ball: `transform:${groundTransform(p.x, p.y)};opacity:${alpha}`,
    body: `transform:scale(${num(ballScale(p.z))})`,
    squash: `transform:scale(${p.squash ? "1.13,1.07" : "1,1"})`,
    trail: `transform:rotate(${num(p.heading)}deg) scale(1,${num(0.3 + 0.95 * streak)});opacity:${num(streak * streak * 0.55)}`,
    heading: `transform:rotate(${num(along)}deg)`,
    strip: `transform:translate3d(${pct((-p.phase * 100) / PHASES)},0,0)`,
    shadow: `transform:${shadowTransform(p.x, p.y, p.z)};opacity:${alpha}`,
    spread: `transform:scale(${num(shadow.scale)})`,
    core: `opacity:${shadow.core}`,
    soft: `opacity:${shadow.soft}`,
  };
}

export type Part = keyof ReturnType<typeof poseStyles>;
export const PARTS: Part[] = [
  "ball",
  "body",
  "squash",
  "trail",
  "heading",
  "strip",
  "shadow",
  "spread",
  "core",
  "soft",
];
/** These change at once rather than sliding from one value to the next. */
export const STEPPED: Part[] = ["heading", "strip"];

const styles = new Map<RallyName, string>();

/** `@keyframes ball-<name>-<part>` for one rally. */
export function rallyKeyframes(name: RallyName): string {
  const known = styles.get(name);
  if (known) return known;

  const { poses, spin, loop } = rallyTimeline(RALLIES[name]);
  const frames = Object.fromEntries(PARTS.map((part) => [part, ""])) as Record<Part, string>;
  const key = (time: number) => pct(Math.min(100, (time / loop) * 100));

  const all = poses.map((pose) => poseStyles(pose));
  for (const part of PARTS) {
    if (part === "strip") continue;
    all.forEach((css, i) => {
      // A value held through its neighbours needs no keyframe of its own.
      const held = i > 0 && i < all.length - 1 && all[i - 1][part] === css[part] && all[i + 1][part] === css[part];
      if (!held) frames[part] += `${key(poses[i].time)}{${css[part]}}`;
    });
  }
  let shown = -1;
  for (const { time, phase } of spin) {
    if (phase === shown) continue;
    shown = phase;
    frames.strip += `${key(time)}{transform:translate3d(${pct((-phase * 100) / PHASES)},0,0)}`;
  }

  const css = PARTS.map((part) => `@keyframes ball-${name}-${part}{${frames[part]}}`).join("");
  styles.set(name, css);
  return css;
}
