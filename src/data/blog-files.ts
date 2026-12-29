import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Filenames carry a date so posts sort on disk; URLs leave it out. */
export function blogPostId(entry: string): string {
  return entry.replace(/\.mdx$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
}

/** Every post's slug, drafts included, read from disk so the schema can use it. */
export function blogSlugs(directory: string): Set<string> {
  return new Set(
    readdirSync(directory)
      .filter((entry) => entry.endsWith(".mdx"))
      .map(blogPostId),
  );
}

/**
 * Last-modified dates keyed by post path. The Astro config can't import
 * astro:content, so this reads the two date fields from frontmatter itself.
 */
export function blogLastModified(directory: string): Map<string, string> {
  const dates = new Map<string, string>();

  for (const entry of readdirSync(directory)) {
    if (!entry.endsWith(".mdx")) continue;

    const source = readFileSync(join(directory, entry), "utf8");
    const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
    const value =
      frontmatter.match(/^updatedDate:\s*["']?([^"'\s#]+)/m)?.[1] ??
      frontmatter.match(/^pubDate:\s*["']?([^"'\s#]+)/m)?.[1];
    if (!value) throw new Error(`${entry}: missing pubDate`);

    dates.set(`/blog/${blogPostId(entry)}`, new Date(value).toISOString());
  }

  return dates;
}
