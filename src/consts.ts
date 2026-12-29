export const PERSON = {
  name: "Garrett Ladley",
  role: "Software Engineer",
  company: "Klaviyo",
  location: "Boston, MA",
  bio: "I work on products and distributed systems.",
  description:
    "Software engineer specializing in Go and Rust, passionate about building products, backend development, and distributed systems.",
  knowsAbout: [
    "Go",
    "Rust",
    "Backend Development",
    "Distributed Systems",
    "AI Agents",
    "Infrastructure",
  ],
  alumniOf: [
    {
      "@type": "CollegeOrUniversity",
      name: "Northeastern University",
    },
    {
      "@type": "HighSchool",
      name: "New Canaan High School",
    },
    {
      "@type": "MiddleSchool",
      name: "Hong Kong International School",
    },
  ],
} as const;

export const AUTHOR = PERSON.name;
export const ROLE_AND_COMPANY = `${PERSON.role} at ${PERSON.company}`;
export const SITE_DESCRIPTION = `${ROLE_AND_COMPANY} in ${PERSON.location}, building products, distributed systems, and developer tools in Go and Rust.`;

/** This site's own source, where every post's edits are public. */
export const REPOSITORY_URL = "https://github.com/garrettladley/self";

export const SOCIAL_PROFILES = {
  x: {
    label: "X",
    url: "https://x.com/garrettladley",
    handle: "@garrettladley",
  },
  github: {
    label: "GitHub",
    url: "https://github.com/garrettladley",
    handle: "@garrettladley",
  },
  linkedin: {
    label: "LinkedIn",
    url: "https://www.linkedin.com/in/garrettladley",
    handle: "@garrettladley",
  },
} as const;
