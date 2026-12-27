import { SECONDS } from "../../card.ts";
import { clamp, spring, wrap } from "./motion.ts";

// A working day in the United States, read left to right in Eastern time. The East Coast logs
// on, breaks for lunch, and logs off; the West Coast arrives three hours behind, on top.

const FROM = 5.5;
const UNTIL = 23;

const ease = (from: number, to: number, x: number) => {
  const k = clamp((x - from) / (to - from));
  return k * k * (3 - 2 * k);
};

/** How much of a coast is at work, from 0 to 1, at an hour on its own clock. */
const working = (hour: number, start: number, lunch: number) => {
  const away = lunch * Math.exp(-(((hour - 12.6) / 1.05) ** 2));
  return ease(start, start + 2.4, hour) * (1 - ease(16.2, 19, hour)) * (1 - away);
};

/** Whatever runs overnight. */
const NIGHT = 0.1;

export interface Load {
  east: number;
  west: number;
  /** Subscribers move in when both coasts leave, and are pushed out when they return. */
  busy: number;
}

/** The day in `count` slices. Each has springs, so work arrives and leaves in a wave. */
export function workday(count: number) {
  const slices = Array.from({ length: count }, (_, i) => {
    const across = i / (count - 1);
    const hour = FROM + (UNTIL - FROM) * across;
    // The West starts slowly and skips lunch, so the day keeps the shape everyone knows from a
    // traffic graph: a hump, a dip, and a bigger hump.
    const day = {
      east: NIGHT + working(hour, 6.8, 0.62) * 1.32,
      west: working(hour - 3, 9.4, 0) * 0.86,
    };
    const off = 0.4 + across * 0.75;
    const on = 2.1 + across * 1.9;
    const follow = (low: number, high: number, late: number, stiffness: number, damping: number) =>
      spring(
        [
          { at: off + late, to: low },
          { at: on + late, to: high },
        ],
        stiffness,
        damping,
      );
    return {
      east: follow(NIGHT, day.east, 0, 150, 13),
      west: follow(0, day.west, 0.13, 150, 12),
      busy: follow(NIGHT, day.east + day.west, 0.06, 90, 13),
    };
  });
  return (t: number): Load[] => {
    const s = wrap(t * SECONDS, SECONDS);
    return slices.map(({ east, west, busy }) => {
      const load = { east: Math.max(0.05, east(s)), west: Math.max(0, west(s)) };
      return { ...load, busy: Math.max(load.east + load.west, busy(s)) };
    });
  };
}
