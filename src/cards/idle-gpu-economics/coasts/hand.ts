import { HEIGHT, SECONDS, WIDTH } from "../../card.ts";
import { clamp, mix } from "./motion.ts";

// Marks made by hand: edges wander, ink swells and thins, and nothing is quite straight.

const PAPER = "#ecebe4";
export const INK = "#1b1a17";

export type Point = [number, number];

/** Points along a smooth curve through `points`. */
export function curve(points: Point[], detail = 28): Point[] {
  const last = points.length - 1;
  // Past either end the curve carries straight on, so points stay evenly spread up to the tips.
  const beyond = (end: Point, inner: Point): Point => [
    2 * end[0] - inner[0],
    2 * end[1] - inner[1],
  ];
  const at = (i: number) => {
    if (i < 0) return beyond(points[0], points[1]);
    return i > last ? beyond(points[last], points[last - 1]) : points[i];
  };
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let n = 0; n < detail; n++) {
      const k = n / detail;
      const axis = (j: 0 | 1) => {
        const slope = c[j] - a[j];
        const bend = 2 * a[j] - 5 * b[j] + 4 * c[j] - d[j];
        const twist = 3 * (b[j] - c[j]) + d[j] - a[j];
        return b[j] + 0.5 * k * (slope + k * (bend + k * twist));
      };
      out.push([axis(0), axis(1)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export function paper(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/** How many times a second everything is redrawn, and how many drawings it cycles through. */
const REDRAWS = 6;
const DRAWINGS = 4;

/** Which drawing is showing at `t` around the loop. */
export const drawing = (t: number) => Math.floor(t * SECONDS * REDRAWS) % DRAWINGS;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A fixed random number from -1 to 1 for each `seed`. */
export const jitter = (seed: number) => hash(seed) * 2 - 1;

/** Smooth noise from -1 to 1, changing about once per unit of `x`. */
const noise = (x: number, seed: number) => {
  const i = Math.floor(x);
  const k = x - i;
  return mix(jitter(i + seed * 57), jitter(i + 1 + seed * 57), k * k * (3 - 2 * k));
};

/** Noise that mostly holds still, and shifts a little with each drawing. */
const shaky = (x: number, seed: number, frame: number) =>
  noise(x, seed) * 0.8 + noise(x, seed + 101 + frame * 13) * 0.2;

/** Points about `step` apart along straight runs between `points`. */
function walk(points: Point[], step: number): Point[] {
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let j = 1; j <= n; j++) out.push([mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]);
  }
  return out;
}

interface Mark {
  color?: string | CanvasGradient;
  seed: number;
  frame: number;
}

/** A pen stroke through `points`, pressed harder in some places than others. */
export function ink(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  { color = INK, seed, frame, width = 9 }: Mark & { width?: number },
) {
  const path = walk(points, 5);
  const last = path.length - 1;
  const left: Point[] = [];
  const right: Point[] = [];
  const radius = (i: number) => {
    const tip = 0.68 + 0.32 * clamp(Math.min(i, last - i) / 14);
    return (width / 2) * tip * (1 + 0.36 * shaky(i / 9, seed, frame));
  };
  const middle = path.map(([x, y], i): Point => {
    const drift = width * 0.28;
    return [x + drift * shaky(i / 13, seed + 1, frame), y + drift * shaky(i / 13, seed + 2, frame)];
  });
  middle.forEach(([x, y], i) => {
    const before = middle[Math.max(0, i - 1)];
    const after = middle[Math.min(last, i + 1)];
    const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
    const r = radius(i) / (Math.hypot(dx, dy) || 1);
    left.push([x - dy * r, y + dx * r]);
    right.unshift([x + dy * r, y - dx * r]);
  });
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of [...left, ...right]) ctx.lineTo(x, y);
  ctx.fill();
  for (const i of [0, last]) {
    ctx.beginPath();
    ctx.arc(middle[i][0], middle[i][1], radius(i), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A shape snipped out of coloured paper: straight cuts that miss their corners a little. */
export function cutout(
  ctx: CanvasRenderingContext2D,
  corners: Point[],
  { color = INK, seed, frame, loose = 4 }: Mark & { loose?: number },
) {
  const missed = corners.map(
    ([x, y], i): Point => [x + loose * jitter(seed * 31 + i), y + loose * jitter(seed * 37 + i)],
  );
  ctx.fillStyle = color;
  ctx.beginPath();
  walk([...missed, missed[0]], 26).forEach(([x, y], i) => {
    ctx.lineTo(
      x + loose * 0.3 * shaky(i, seed + 3, frame),
      y + loose * 0.3 * shaky(i, seed + 4, frame),
    );
  });
  ctx.fill();
}

/** A dry stick of chalk dragged along `points`: grain that thins out wherever it skips. */
export function chalk(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  { color = INK, seed, frame, width = 4 }: Mark & { width?: number },
) {
  const STEP = 1.2;
  ctx.fillStyle = color;
  walk(points, STEP).forEach(([x, y], i) => {
    const pressure = 0.62 + 0.75 * shaky(i / 19, seed, frame);
    const dx = 1.6 * shaky(i / 24, seed + 1, frame);
    const dy = 1.6 * shaky(i / 24, seed + 2, frame);
    for (let n = 0; n < 3; n++) {
      const grain = seed * 1009 + i * 7 + n * 2;
      if (hash(grain) > pressure) continue;
      const size = 0.5 + 0.75 * hash(grain + 0.5);
      ctx.beginPath();
      ctx.arc(
        x + dx + (width / 2) * jitter(grain + 0.25),
        y + dy + (width / 2) * jitter(grain + 0.75),
        size,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
}
