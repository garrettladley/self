import { FPS, SECONDS, type DrawCard } from "../card.ts";
import { chalk, curve, cutout, drawing, ink, jitter, paper, type Point } from "./coasts/hand.ts";
import { clamp } from "./coasts/motion.ts";
import { workday } from "./coasts/workday.ts";

// Enterprise demand over one day in cut paper, a strip an hour: the East Coast underneath, the
// West Coast piled on top. Subscribers hang from capacity in orange, taking the room that's left.

/** Sheets of paper, each with the chalk that shows up on it. */
const EAST = [
  ["#4b46c2", "#a9a5f2"],
  ["#3b37a3", "#8f8ae6"],
  ["#5a55d6", "#bcb9f7"],
];
const WEST = [
  ["#935efd", "#d9c6ff"],
  ["#a77bfd", "#5b2fc0"],
  ["#8049ee", "#cdb4ff"],
];
const ROOM = [
  ["#fd690e", "#ffc08f"],
  ["#f79411", "#a84a00"],
  ["#fd7d2c", "#ffd3b0"],
  ["#f0580a", "#ffb27d"],
];

const COUNT = 18;
const LEFT = 108;
const RIGHT = 1092;
const CAPACITY = 78;
const FLOOR = 566;
/** One coast at full strength. */
const FULL = 156;
const PITCH = (RIGHT - LEFT) / COUNT;
/** The gap the pen line runs through, on either side of it. */
const GAP = 24;

const day = workday(COUNT);

export const draw: DrawCard = (ctx, t) => {
  const frame = drawing(t);
  const load = day(t);
  const before = day(t - 3 / (FPS * SECONDS));
  const middle = (i: number) => LEFT + PITCH * (i + 0.5);
  paper(ctx);

  // Traced over the paper by eye, so it cuts the corners the strips don't.
  const traced = (heights: number[]) =>
    heights.map((height, i) => {
      const near = (n: number) => heights[Math.min(COUNT - 1, Math.max(0, n))];
      return FLOOR - ((near(i - 1) + 4 * height + near(i + 1)) / 6) * FULL - GAP;
    });
  const outline = traced(load.map(({ east, west }) => east + west));
  const flooded = traced(load.map(({ busy }) => busy));

  /** Ends are snipped roughly along the line, so paper keeps to its own side of it. */
  const slope = (i: number) =>
    (outline[Math.min(COUNT - 1, i + 1)] - outline[Math.max(0, i - 1)]) / (2 * PITCH);

  /** A crooked strip from `from`, which stays put, to `to`, which swings by `sway`. */
  const strip = (
    i: number,
    from: number,
    to: number,
    [color, mark]: string[],
    seed: number,
    { width = PITCH - 3, sway = 0, tilt = 0, spine = false } = {},
  ) => {
    const tall = Math.abs(to - from);
    const up = Math.sign(to - from);
    const loose = clamp(tall / 60, 0.25, 1);
    const near = (width / 2) * (1 + 0.1 * jitter(seed + 11));
    const far = (width / 2) * (1 + 0.14 * jitter(seed + 12));
    const lean = (6 * jitter(seed + 13) + sway) * loose;
    const slant = (5 * jitter(seed + 14) - (tilt * width) / 2) * loose;
    const x = middle(i);
    const corners: Point[] = [
      [x - near, from],
      [x - far + lean, to + slant],
      [x + far + lean, to - slant],
      [x + near, from],
    ];
    cutout(ctx, corners, { color, seed, frame, loose: 3 * loose });

    if (tall < 46) return;
    if (spine) {
      // Hanging strips are narrow, so they get a single line down the middle.
      const end: Point = [x + lean * 0.9, to - up * 16];
      chalk(ctx, [[x, from + up * 13], end], { color: mark, seed: seed * 5, frame });
      return;
    }
    const [a, b, c, d] = corners;
    const inset = 10;
    const inner: Point[] = [
      [a[0] + inset, a[1] + up * inset],
      [b[0] + inset, b[1] - up * inset],
      [c[0] - inset, c[1] - up * inset],
      [d[0] - inset, d[1] + up * inset],
    ];
    // Each side is its own stroke, and they overshoot or fall short of the corners.
    const sides: [Point, Point][] = [
      [inner[0], inner[1]],
      [inner[1], inner[2]],
      [inner[3], inner[2]],
      [inner[0], inner[3]],
    ];
    sides.forEach((side, n) =>
      chalk(ctx, side, { color: mark, seed: seed * 5 + n, frame, width: 3.5 }),
    );
  };

  load.forEach(({ east, west }, i) => {
    const speed = east + west - before[i].east - before[i].west;
    const sway = clamp(speed * 70, -16, 16);
    const seam = FLOOR - east * FULL;

    const bottom = Math.min(flooded[i], outline[i]) - GAP;
    const top = CAPACITY + 16 + 3 * jitter(i + 400);
    if (bottom - top > 12) {
      const width = PITCH * 0.62;
      strip(i, top, bottom, ROOM[(i * 3) % ROOM.length], i + 300, {
        width,
        sway: -sway,
        tilt: slope(i),
        spine: true,
      });
    }

    strip(i, FLOOR, seam, EAST[(i * 2) % EAST.length], i + 1, {
      sway: sway / 2,
      tilt: west * FULL > 12 ? 0 : slope(i) * 0.6,
    });
    if (west * FULL > 12) {
      strip(i, seam - 3, seam - west * FULL, WEST[(i * 2 + 1) % WEST.length], i + 201, {
        sway,
        tilt: slope(i) * 0.6,
      });
    }
  });

  ink(
    ctx,
    curve([
      [LEFT - 30, CAPACITY + 5],
      [LEFT + 300, CAPACITY - 4],
      [LEFT + 640, CAPACITY + 4],
      [RIGHT + 32, CAPACITY - 3],
    ]),
    { seed: 900, frame, width: 11 },
  );
  const line = outline.map((y, i): Point => [middle(i), y]);
  const ends = [outline[0] + 5, outline[COUNT - 1] + 2];
  ink(ctx, curve([[LEFT - 34, ends[0]], ...line, [RIGHT + 36, ends[1]]], 12), {
    seed: 950,
    frame,
    width: 11,
  });
};
