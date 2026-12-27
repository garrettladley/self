/** Illustrative cluster load, Pacific time. */
export interface Day {
  id: string;
  name: string;
  /** Twelve two-hour buckets: [enterprise %, subscriber %]. */
  slots: [number, number][];
}

export const DAYS: Day[] = [
  {
    id: "weekday",
    name: "Weekday",
    slots: [
      [24, 34],
      [22, 30],
      [38, 28],
      [76, 16],
      [84, 12],
      [82, 14],
      [78, 16],
      [70, 20],
      [56, 26],
      [42, 30],
      [32, 32],
      [26, 32],
    ],
  },
  {
    id: "weekend",
    name: "Weekend",
    slots: [
      [16, 40],
      [14, 36],
      [16, 38],
      [22, 44],
      [26, 48],
      [28, 50],
      [26, 48],
      [24, 46],
      [22, 44],
      [20, 42],
      [18, 40],
      [16, 38],
    ],
  },
  {
    id: "holiday",
    name: "Holiday",
    slots: [
      [8, 32],
      [8, 30],
      [10, 36],
      [12, 46],
      [14, 52],
      [14, 54],
      [12, 52],
      [12, 50],
      [10, 46],
      [10, 42],
      [8, 36],
      [8, 32],
    ],
  },
];

export const average = (slots: [number, number][]): [number, number] => [
  Math.round(slots.reduce((n, s) => n + s[0], 0) / slots.length),
  Math.round(slots.reduce((n, s) => n + s[1], 0) / slots.length),
];
