/** The four holiday offers. Days count from December 18, and `bar` ends exclusive. */
export const START = Date.UTC(2026, 11, 18);
export const DAYS = 25; // December 18 through January 11.
const day = (month: number, date: number) =>
  Math.round((Date.UTC(month === 12 ? 2026 : 2027, month - 1, date) - START) / 864e5);

export const OFFERS = [
  {
    id: "anthropic",
    name: "Anthropic",
    goal: "Fill idle capacity",
    bar: [day(12, 21), day(1, 3) + 1],
    dots: [] as number[],
    span: "Doubled limits, December 21 to January 3",
    move: "All day long, plus a one-time reset and extra guest passes.",
    url: "https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion",
    source: "Terms",
  },
  {
    id: "openai",
    name: "OpenAI",
    goal: "Keep subscribers",
    bar: undefined,
    dots: [day(12, 25), day(12, 26), day(12, 27), day(12, 28), day(12, 29)],
    span: "Resets every day, December 25 to 29",
    move: "Tibo called the fifth the “last one for a bit.”",
    url: "https://x.com/thsottiaux/status/2138086935554113935",
    source: "Post",
  },
  {
    id: "google",
    name: "Google",
    goal: "Give bonus resets",
    bar: undefined,
    dots: [day(12, 24), day(12, 28)],
    span: "Resets on December 24 and 28",
    move: "For Antigravity only. Weekly refresh dates didn’t move either time.",
    url: "https://x.com/_mohansolo/status/2137657618319728735",
    source: "Post",
  },
  {
    id: "spacexsi",
    name: "SpaceXSI",
    goal: "Acquire new customers",
    bar: [day(12, 22), day(1, 4) + 1],
    dots: [] as number[],
    span: "Doubled weekly limits, December 22 to January 4",
    move: "Paired with two-week trials that renew at $30 a month, and $25 referral credits.",
    url: "https://x.com/bot/status/2135511441415491678",
    source: "Post",
  },
];
