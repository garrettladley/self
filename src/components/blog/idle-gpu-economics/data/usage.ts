/**
 * One week of a $200 plan as 5-hour windows, for four kinds of user. The patterns and the
 * cap height are modeled. The weekly total is Theo's estimate at 2x.
 */
export type Who = "light" | "heavy" | "swarm" | "nonstop";

const WINDOWS = 34; // 168 hours in 5-hour windows, rounded up.
export const WEEK_USD = 6000;
export const CAP = 2.5; // Percent of the weekly allowance allowed per window.

// Demand per window, scaled so each pattern totals a set share of the weekly allowance.
const shape = (total: number, busy: (i: number) => number) => {
  const raw = Array.from({ length: WINDOWS }, (_, i) => busy(i));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => (v / sum) * total);
};
const slot = (i: number) => ({
  day: Math.floor((i * 5 + 2.5) / 24),
  hour: (i * 5 + 2.5) % 24,
});
export const DEMAND: Record<Who, number[]> = {
  light: shape(6, (i) => {
    const { day, hour } = slot(i);
    return day < 5 && hour > 12 && hour < 18 ? 1 + ((i * 7) % 5) / 6 : 0;
  }),
  heavy: shape(20, (i) => {
    const { day, hour } = slot(i);
    return day < 5 && hour > 8 && hour < 21 ? 2 + ((i * 5) % 4) / 3 : 0;
  }),
  swarm: shape(42, (i) => {
    const { day, hour } = slot(i);
    return hour > 7 ? (day < 5 ? 3 : 2) + ((i * 5) % 4) / 5 : 0;
  }),
  nonstop: shape(100, () => 1),
};

export const VERDICT: Record<Who, [capped: string, open: string]> = {
  light: [
    "A few prompts a day. Almost the whole allowance expires.",
    "Taking the cap away changes nothing for this user.",
  ],
  heavy: [
    "Work comes in bursts. No window reaches the cap, and most of the week expires.",
    "Taking the cap away changes nothing for this user.",
  ],
  swarm: [
    "Parallel agents, with someone reviewing. More than half still expires.",
    "Taking the cap away changes nothing for this user.",
  ],
  nonstop: [
    "Running 24/7 fills every window to the cap, and the rest is metered.",
    "Without the cap, running 24/7 drains the whole week and nothing expires.",
  ],
};

/** What a week comes to, in API-equivalent dollars. */
export function outcome(who: Who, capped: boolean) {
  const sum = (f: (v: number) => number) => DEMAND[who].reduce((n, v) => n + f(v), 0);
  const used = sum((v) => (capped ? Math.min(v, CAP) : v));
  const usd = (percent: number) => Math.round((percent / 100) * WEEK_USD);
  return { used: usd(used), expires: usd(100 - used), metered: usd(sum((v) => v) - used) };
}
