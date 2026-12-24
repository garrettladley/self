import type { APIRoute } from "astro";
import { projectHref, projects } from "../data/projects";
import { library } from "../data/library";
import { experience } from "../data/experience";
import { AUTHOR, SITE_DESCRIPTION, SOCIAL_PROFILES } from "../consts";
import { getBlogPosts, type BlogPost } from "../data/blog";
import { withOutboundTracking } from "../utils/outbound-url";
import { getSiteUrl } from "../utils/site-url";

function generateLlmsTxt(posts: BlogPost[], site: URL): string {
  const absoluteUrl = (path: string) => new URL(path, site).href;

  const projectLines = projects
    .map((p) => {
      const href = projectHref(p);
      const prefix = href
        ? `[${p.name}](${withOutboundTracking(href, "llms", site)})`
        : `${p.name} (private)`;
      return `- ${prefix}: ${p.description} (${p.tools.join(", ")})`;
    })
    .join("\n");

  const bookLines = library
    .map((year) => `- ${year.year}:\n${year.books.map((b) => `  - ${b.title}`).join("\n")}`)
    .join("\n");

  const experienceLines = experience
    .map((entry) => {
      const location = entry.location ? `; ${entry.location}` : "";
      const noteLink = entry.note ? withOutboundTracking(entry.note.href, "llms", site) : "";
      const note = entry.note ? `: ${entry.note.text} [${entry.note.linkLabel}](${noteLink})` : "";
      return `- ${entry.role} at ${entry.company} (${entry.period}${location})${note}`;
    })
    .join("\n");

  const writingSection =
    posts.length > 0
      ? `## Writing\n\n${posts
          .map(
            (post) =>
              `- [${post.data.title}](${absoluteUrl(`/blog/${post.id}`)}): ${post.data.description}`,
          )
          .join("\n")}\n\n`
      : "";

  const writingPageLine =
    posts.length > 0 ? `- [Writing](${absoluteUrl("/blog")}): Writing by ${AUTHOR}` : "";

  const pageLines = [
    `- [Home](${absoluteUrl("/")}): Overview with role, location, and focus areas`,
    `- [Experience](${absoluteUrl("/experience")}): Professional history with roles, dates, locations, and career notes`,
    writingPageLine,
    `- [Projects](${absoluteUrl("/projects")}): Open-source and personal software projects`,
    `- [Library](${absoluteUrl("/library")}): Books read by year`,
    posts.length > 0 ? `- [RSS](${absoluteUrl("/rss.xml")}): Feed for new writing` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return `# ${AUTHOR}

> Personal website of ${AUTHOR}.

## About

${SITE_DESCRIPTION}

## Links

- Website: ${site.origin}
- GitHub: ${withOutboundTracking(SOCIAL_PROFILES.github.url, "llms", site)}
- LinkedIn: ${withOutboundTracking(SOCIAL_PROFILES.linkedin.url, "llms", site)}
- X: ${withOutboundTracking(SOCIAL_PROFILES.x.url, "llms", site)}

## Pages

${pageLines}

## Experience

${experienceLines}

${writingSection}## Projects

${projectLines}

## Library

${bookLines}
`;
}

export const GET: APIRoute = async (context) => {
  const posts = await getBlogPosts();

  return new Response(generateLlmsTxt(posts, getSiteUrl(context)), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
