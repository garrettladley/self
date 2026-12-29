export interface ExperienceEntry {
  company: string;
  role: string;
  period: string;
  location?: string;
  /** Shown as a one-word link after the role; `text` is the full sentence. */
  note?: {
    label: string;
    text: string;
    href: string;
  };
}

export const experience: ExperienceEntry[] = [
  {
    company: "Klaviyo",
    role: "Software Engineer",
    period: "2026 – Present",
    location: "Boston, MA",
  },
  {
    company: "Agency AI",
    role: "Member of Technical Staff",
    period: "2025 – 2026",
    location: "New York City",
    note: {
      label: "Acquired",
      text: "Agency was acquired by Klaviyo in 2026.",
      href: "https://techcrunch.com/2026/08/05/klaviyo-acquires-elias-torres-agency-in-full-circle-reunion-for-tech-founders/",
    },
  },
];
