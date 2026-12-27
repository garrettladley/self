import { SECONDS } from "../../card.ts";

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const wrap = (x: number, n: number) => ((x % n) + n) % n;

/** Something that happens to a spring: a new place to settle, a shove, or both. */
export interface Beat {
  at: number;
  to?: number;
  kick?: number;
}

/**
 * A damped spring following beats, in seconds, that repeat every loop. It's simulated ahead of
 * time over enough loops to forget where it started, so its last moment runs into its first.
 */
export function spring(beats: Beat[], stiffness: number, damping: number) {
  const rate = 480;
  const steps = SECONDS * rate;
  const samples = new Float64Array(steps);
  const queue = beats.map((beat) => ({ ...beat, step: Math.round(beat.at * rate) }));
  let target = beats.findLast((beat) => beat.to !== undefined)?.to ?? 0;
  let x = target;
  let v = 0;
  for (let step = 0; step < steps * 3; step++) {
    const now = step % steps;
    for (const beat of queue) {
      if (beat.step !== now) continue;
      target = beat.to ?? target;
      v += beat.kick ?? 0;
    }
    v += ((target - x) * stiffness - v * damping) / rate;
    x += v / rate;
    samples[now] = x;
  }
  return (seconds: number) => {
    const at = wrap(seconds, SECONDS) * rate;
    const i = Math.floor(at);
    return mix(samples[i % steps], samples[(i + 1) % steps], at - i);
  };
}
