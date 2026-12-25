// The ball itself, drawn from geometry. No image file.
//
// Two pictures, both made once on the client:
//   • a strip of views of the felt and seam turning about one axis, stepped
//     through by CSS to make the spin;
//   • the light on it (shadow side, highlight, felt fringe), which stays put
//     while the ball turns underneath, as light does.
//
// In ball space X is to the right, Y is the direction of travel (up the
// picture) and Z is towards the viewer.

export type Point = [number, number, number];

// ── The seam ────────────────────────────────────────────────────────────────
// The two-lobed curve of a real ball, on the unit sphere:
//   x = a cos t + b cos 3t,  y = a sin t − b sin 3t,  z = 2√(ab) sin 2t
// with a + b = 1, which puts every point exactly on the sphere.
const A = 0.72;
const B = 1 - A;

export function seamPoint(t: number): Point {
  return [
    A * Math.cos(t) + B * Math.cos(3 * t),
    A * Math.sin(t) - B * Math.sin(3 * t),
    2 * Math.sqrt(A * B) * Math.sin(2 * t),
  ];
}

const turnX = ([x, y, z]: Point, a: number): Point => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
};
const turnY = ([x, y, z]: Point, a: number): Point => [
  x * Math.cos(a) + z * Math.sin(a),
  y,
  z * Math.cos(a) - x * Math.sin(a),
];

/** How the ball is held, so the axis of spin is not one of the seam's own. */
const hold = (p: Point) => turnY(turnX(p, 0.5), 0.62);

/**
 * Spin the ball forward by `angle`: the face towards the viewer moves the way
 * the ball is travelling. That is topspin; a slice runs the angle backwards.
 */
export const spinForward = (p: Point, angle: number): Point => turnX(p, -angle);

// ── The turning face ────────────────────────────────────────────────────────
const SEAM_STEPS = 144;
/** Half the seam's width, in radii. */
const SEAM_HALF = 0.066;
/** The ball's radius within its square cell; the rest is room for the fringe. */
export const DISC = 0.45;

interface Ribbon {
  left: Point;
  right: Point;
}

function ribbon(half: number): Ribbon[] {
  return Array.from({ length: SEAM_STEPS + 1 }, (_, i) => {
    const t = (i / SEAM_STEPS) * 2 * Math.PI;
    const p = seamPoint(t);
    const q = seamPoint(t + 0.001);
    const d: Point = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    // Across the seam, lying on the surface: p × direction.
    const n: Point = [
      p[1] * d[2] - p[2] * d[1],
      p[2] * d[0] - p[0] * d[2],
      p[0] * d[1] - p[1] * d[0],
    ];
    const len = Math.hypot(...n);
    const side = (s: number): Point => {
      const e: Point = [p[0] + (n[0] / len) * s, p[1] + (n[1] / len) * s, p[2] + (n[2] / len) * s];
      const l = Math.hypot(...e);
      return hold([e[0] / l, e[1] / l, e[2] / l]);
    };
    return { left: side(half), right: side(-half) };
  });
}

/** A small repeatable random source, so the felt is the same every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function flecks(count: number) {
  const random = seeded(7);
  return Array.from({ length: count }, () => {
    const z = random() * 2 - 1;
    const a = random() * 2 * Math.PI;
    const r = Math.sqrt(1 - z * z);
    return {
      p: [r * Math.cos(a), r * Math.sin(a), z] as Point,
      pale: random() > 0.45,
      size: 0.6 + random(),
      lie: random() * Math.PI,
    };
  });
}

export interface BallColours {
  felt: string;
  seam: string;
  shade: string;
  light: string;
}

/**
 * For a strip of `phases` square cells of `cell` pixels side by side, one turn
 * in all: returns the painter of cell `k`, so the work can be spread out.
 */
export function spinPainter(
  ctx: CanvasRenderingContext2D,
  cell: number,
  phases: number,
  colours: BallColours,
) {
  // Drawn small, a true-width seam all but vanishes and the spin with it.
  const half = cell < 80 ? SEAM_HALF * 1.25 : SEAM_HALF;
  const seam = ribbon(half);
  const groove = ribbon(half * 1.75);
  // Fibres finer than a pixel are cost with nothing to show for it.
  const nap = flecks(Math.round(Math.min(1100, cell * 9)));
  const patches = flecks(46);
  const r = cell * DISC;

  return (k: number) => {
    const cx = (k + 0.5) * cell;
    const cy = cell / 2;
    const angle = (k / phases) * 2 * Math.PI;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    ctx.clip();
    ctx.globalAlpha = 1;
    ctx.fillStyle = colours.felt;
    ctx.fill();

    // Felt moves with the ball, which is half of seeing it turn: soft uneven
    // patches that read at any size, and short fibres that read up close.
    for (const f of patches) {
      const [x, y, z] = spinForward(f.p, angle);
      if (z < 0.1) continue;
      const px = cx + x * r;
      const py = cy - y * r;
      const size = f.size * r * 0.2;
      const colour = f.pale ? colours.light : colours.shade;
      const soft = ctx.createRadialGradient(px, py, 0, px, py, size);
      soft.addColorStop(0, colour);
      soft.addColorStop(1, colour.replace(")", " / 0)"));
      ctx.globalAlpha = (f.pale ? 0.3 : 0.16) * z;
      ctx.fillStyle = soft;
      ctx.fillRect(px - size, py - size, 2 * size, 2 * size);
    }
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(0.5, r * 0.016);
    // One path for the pale fibres and one for the dark: far cheaper.
    for (const pale of [true, false]) {
      ctx.globalAlpha = pale ? 0.42 : 0.2;
      ctx.strokeStyle = pale ? colours.light : colours.shade;
      ctx.beginPath();
      for (const f of nap) {
        if (f.pale !== pale) continue;
        const [x, y, z] = spinForward(f.p, angle);
        if (z < 0.08) continue;
        const long = f.size * r * 0.022;
        const dx = Math.cos(f.lie) * long;
        const dy = Math.sin(f.lie) * long;
        ctx.moveTo(cx + x * r - dx, cy - y * r - dy);
        ctx.lineTo(cx + x * r + dx, cy - y * r + dy);
      }
      ctx.stroke();
    }

    // The front-facing part of the seam only, smeared a little along its turn.
    const band = (edges: Ribbon[], turn: number, alpha: number, colour: string) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let i = 0; i < SEAM_STEPS; i++) {
        const quad = [edges[i].left, edges[i + 1].left, edges[i + 1].right, edges[i].right].map((p) =>
          spinForward(p, angle + turn),
        );
        if (quad.reduce((sum, p) => sum + p[2], 0) < 0) continue;
        // One winding direction, so overlapping quads never cancel out.
        const area = quad.reduce((sum, p, j) => {
          const q = quad[(j + 1) % 4];
          return sum + p[0] * q[1] - q[0] * p[1];
        }, 0);
        if (area < 0) quad.reverse();
        quad.forEach((p, j) => {
          const x = cx + p[0] * r;
          const y = cy - p[1] * r;
          if (j) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.closePath();
      }
      ctx.fill();
    };
    band(groove, 0, 0.13, colours.shade);
    band(seam, -0.11, 0.3, colours.seam);
    band(seam, 0.11, 0.3, colours.seam);
    band(seam, 0, 0.82, colours.seam);
    ctx.restore();
  };
}

// ── The light on it ─────────────────────────────────────────────────────────
/** Towards the lamp, with "up" the picture pointing at it: about 50° high. */
const LAMP: Point = [0, 0.64, 0.77];

/**
 * How dark and how lit a point of the sphere is, from its surface normal.
 * Felt is matte: a broad soft terminator, no glint, and a darker rim.
 */
export function shading([x, y, z]: Point) {
  const facing = x * LAMP[0] + y * LAMP[1] + z * LAMP[2];
  const lit = Math.min(1, Math.max(0, (facing + 0.3) / 1.3));
  const rim = (1 - Math.max(0, z)) ** 2.5;
  return {
    dark: Math.min(0.86, (1 - lit) ** 1.25 * 0.95 + rim * 0.22),
    bright: Math.max(0, facing) ** 6 * 0.3,
  };
}

/**
 * Draws the light overlay into a square of `cell` pixels. `rgb` turns a CSS
 * colour into the three numbers needed to write pixels.
 */
export function drawShading(
  ctx: CanvasRenderingContext2D,
  cell: number,
  colours: BallColours,
  rgb: (colour: string) => number[],
) {
  const r = cell * DISC;
  const dark = rgb(colours.shade);
  const light = rgb(colours.light);
  const image = ctx.createImageData(cell, cell);

  for (let j = 0; j < cell; j++) {
    for (let i = 0; i < cell; i++) {
      const x = (i + 0.5 - cell / 2) / r;
      const y = (cell / 2 - j - 0.5) / r;
      const d = Math.hypot(x, y);
      const cover = Math.min(1, Math.max(0, (1 - d) * r + 0.5));
      if (!cover) continue;
      const k = d > 1 ? 1 / d : 1;
      const s = shading([x * k, y * k, Math.sqrt(Math.max(0, 1 - (x * k) ** 2 - (y * k) ** 2))]);
      // Highlight laid over shade, as one translucent colour.
      const alpha = s.bright + s.dark * (1 - s.bright);
      const mix = (c: number) =>
        alpha ? (light[c] * s.bright + dark[c] * s.dark * (1 - s.bright)) / alpha : 0;
      image.data.set([mix(0), mix(1), mix(2), Math.round(alpha * cover * 255)], (j * cell + i) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);

  // Felt stands off the surface, so the edge is soft and a little ragged.
  const random = seeded(23);
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(0.5, cell / 230);
  for (let n = 0; n < 420; n++) {
    const a = (n / 420) * 2 * Math.PI + random() * 0.02;
    const s = shading([Math.cos(a) * 0.93, Math.sin(a) * 0.93, 0.37]);
    const from = r * 0.965;
    const to = r * (1.005 + random() * 0.04);
    const lean = a + (random() - 0.5) * 0.14;
    ctx.strokeStyle = s.dark > 0.35 ? colours.shade : colours.felt;
    ctx.globalAlpha = s.dark > 0.35 ? 0.3 : 0.5;
    ctx.beginPath();
    ctx.moveTo(cell / 2 + Math.cos(a) * from, cell / 2 - Math.sin(a) * from);
    ctx.lineTo(cell / 2 + Math.cos(lean) * to, cell / 2 - Math.sin(lean) * to);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
