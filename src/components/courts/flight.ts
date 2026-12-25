// How a tennis ball flies: gravity, air drag, the Magnus force of its spin, and
// the bounce. Centimetres and seconds. x and y are the court's own (origin at
// the centre of the net, see CourtBackdrop), z is height above the surface.

export const BALL_RADIUS = 3.3;
const GRAVITY = 981;
/** Drag: ½·ρ·Cd·A / m for a 58 g, 6.6 cm ball with Cd 0.55, per cm. */
const DRAG = 0.000195;
/** Lift from spin, same form. Topspin pulls harder than a slice holds up. */
const MAGNUS = { top: 0.000072, slice: 0.00004 };
/** What a hard court gives back: vertical speed, and speed along the ground. */
export const BOUNCE = {
  top: { up: 0.75, along: 0.73 },
  slice: { up: 0.66, along: 0.68 },
};
const STEP = 1 / 480;

export type Spin = keyof typeof MAGNUS;
export type Vec3 = [number, number, number];

export interface State {
  t: number;
  p: Vec3;
  v: Vec3;
}

/** One step. Topspin's force is square to the velocity, downward; a slice's, up. */
function step({ t, p, v }: State, spin: Spin, dt: number): State {
  const [vx, vy, vz] = v;
  const speed = Math.hypot(vx, vy, vz);
  const flat = Math.hypot(vx, vy) || 1;
  const lift = (spin === "top" ? 1 : -1) * MAGNUS[spin] * speed;
  const a: Vec3 = [
    -DRAG * speed * vx + lift * (vx / flat) * vz,
    -DRAG * speed * vy + lift * (vy / flat) * vz,
    -GRAVITY - DRAG * speed * vz - lift * flat,
  ];
  const nv: Vec3 = [vx + a[0] * dt, vy + a[1] * dt, vz + a[2] * dt];
  return {
    t: t + dt,
    v: nv,
    p: [
      p[0] + ((vx + nv[0]) / 2) * dt,
      p[1] + ((vy + nv[1]) / 2) * dt,
      p[2] + ((vz + nv[2]) / 2) * dt,
    ],
  };
}

function fly(from: Vec3, velocity: Vec3, spin: Spin, time: number): State[] {
  const path: State[] = [{ t: 0, p: from, v: velocity }];
  let s = path[0];
  while (time - s.t > 1e-9) {
    s = step(s, spin, Math.min(STEP, time - s.t));
    path.push(s);
  }
  return path;
}

/** Determinant of a 3×3 given as columns. */
const det = (a: Vec3, b: Vec3, c: Vec3) =>
  a[0] * (b[1] * c[2] - b[2] * c[1]) -
  b[0] * (a[1] * c[2] - a[2] * c[1]) +
  c[0] * (a[1] * b[2] - a[2] * b[1]);

/** The velocity off the racket that lands the ball on `target` after `time`. */
export function aim(from: Vec3, target: [number, number], time: number, spin: Spin): Vec3 {
  const goal: Vec3 = [target[0], target[1], BALL_RADIUS];
  const end = (v: Vec3) => fly(from, v, spin, time).at(-1)!.p;
  let v: Vec3 = [
    (goal[0] - from[0]) / time,
    (goal[1] - from[1]) / time,
    (goal[2] - from[2]) / time + (GRAVITY * time) / 2,
  ];
  // Newton's method with a numerical Jacobian: a handful of rounds is plenty.
  for (let round = 0; round < 12; round++) {
    const at = end(v);
    const miss: Vec3 = [goal[0] - at[0], goal[1] - at[1], goal[2] - at[2]];
    if (Math.hypot(...miss) < 0.05) break;
    const columns = [0, 1, 2].map((i) => {
      const nudged = [...v] as Vec3;
      nudged[i] += 1;
      const q = end(nudged);
      return [q[0] - at[0], q[1] - at[1], q[2] - at[2]] as Vec3;
    }) as [Vec3, Vec3, Vec3];
    const [a, b, c] = columns;
    const d = det(a, b, c);
    v = [v[0] + det(miss, b, c) / d, v[1] + det(a, miss, c) / d, v[2] + det(a, b, miss) / d];
  }
  return v;
}

export interface Flight {
  /** Off the racket to the bounce, then on to `until`. */
  before: State[];
  after: State[];
}

/**
 * One stroke: struck at `from`, bounces on `target`, carries on until it has
 * gone `until` centimetres past the net (where the next racket meets it).
 */
export function stroke(
  from: Vec3,
  target: [number, number],
  time: number,
  spin: Spin,
  until: number,
): Flight {
  const before = fly(from, aim(from, target, time, spin), spin, time);
  const hit = before.at(-1)!;
  const { up, along } = BOUNCE[spin];
  let s: State = {
    t: hit.t,
    p: [hit.p[0], hit.p[1], BALL_RADIUS],
    v: [hit.v[0] * along, hit.v[1] * along, -hit.v[2] * up],
  };
  const after = [s];
  const side = Math.sign(target[1] - from[1]);
  while (s.p[1] * side < until && s.p[2] >= BALL_RADIUS && after.length < 2000) {
    s = step(s, spin, STEP);
    after.push(s);
  }
  return { before, after };
}
