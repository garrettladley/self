import { SOCIAL_PROFILES } from "../consts";

type ProjectEntry = {
  description: string;
  /** A shorter description for the home page, where the name is already in view. */
  summary?: string;
  tools: string[];
} & (
  | { visibility: "private" }
  | { visibility: "closed-source"; url: string }
  /** Lives on GitHub under its slug. */
  | { visibility: "open-source" }
);

/**
 * Every project by slug, newest first. The slug is the name shown on the site
 * and, for open-source projects, the GitHub repo.
 */
const catalog = {
  isthetdown: {
    visibility: "closed-source",
    url: "https://isthetdown.com",
    description: "Unofficial T status page",
    summary: "status page for the T",
    tools: ["TypeScript"],
  },
  ku: {
    visibility: "open-source",
    description: "A Sudoku engine and TUI",
    summary: "Sudoku engine & TUI",
    tools: ["Rust"],
  },
  skiplist: {
    visibility: "open-source",
    description: "An implementation of a skiplist",
    summary: "ordered map",
    tools: ["Go"],
  },
  "pkgsite-mcp": {
    visibility: "open-source",
    description: "MCP server for pkg.go.dev",
    summary: "Go docs for agents",
    tools: ["Go"],
  },
  intern: {
    visibility: "private",
    description: "Sandboxed background agents running your infrastructure",
    tools: ["Go"],
  },
  thoop: {
    visibility: "open-source",
    description: "Local-first TUI & MCP for your WHOOP data",
    summary: "WHOOP TUI & MCP",
    tools: ["Go"],
  },
  peli: {
    visibility: "open-source",
    description: "Beli-style restaurant ranking TUI",
    tools: ["Go"],
  },
  smerkle: {
    visibility: "open-source",
    description: "Exploring merkle trees",
    tools: ["Go"],
  },
  strumbra: {
    visibility: "open-source",
    description: "Umbra strings",
    tools: ["Go"],
  },
  repo_reaper: {
    visibility: "open-source",
    description: "Fast, formally verified code search",
    summary: "formally verified code search",
    tools: ["Rust"],
  },
} satisfies Record<string, ProjectEntry>;

export type ProjectSlug = keyof typeof catalog;
export type Project = ProjectEntry & { slug: ProjectSlug };

function getProject(slug: ProjectSlug): Project {
  return { slug, ...catalog[slug] };
}

export const projects: Project[] = (Object.keys(catalog) as ProjectSlug[]).map(getProject);

export function projectHref(project: Project): string | undefined {
  switch (project.visibility) {
    case "private":
      return undefined;
    case "closed-source":
      return project.url;
    case "open-source":
      return `${SOCIAL_PROFILES.github.url}/${project.slug}`;
    default:
      return project satisfies never;
  }
}

/**
 * The projects to show on the home page: the given slugs, in the given order, or
 * else the `count` newest that have something to link to.
 */
export function highlightedProjects({
  slugs,
  count,
}: {
  slugs?: readonly [ProjectSlug, ...ProjectSlug[]];
  count: number;
}): Project[] {
  if (slugs) return slugs.map(getProject);
  return projects.filter((project) => projectHref(project)).slice(0, count);
}
