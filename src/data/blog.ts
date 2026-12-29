import { getCollection, type CollectionEntry } from "astro:content";

import { REPOSITORY_URL } from "../consts";
import { traceOperation } from "../tracing";

export type BlogPost = CollectionEntry<"blog">;

export async function getBlogPosts(): Promise<BlogPost[]> {
  return traceOperation("blog.collect", {}, async (span) => {
    const posts = await getCollection("blog");
    span.setAttribute("blog.entries", posts.length);

    return posts
      .filter((post) => import.meta.env.DEV || !post.data.draft)
      .sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
  });
}

/**
 * The posts named in `readNext`, in order. The schema checks that they exist, but not
 * that they're published, and a cached entry isn't checked again when its target is renamed.
 */
export async function getReadNext(post: BlogPost): Promise<BlogPost[]> {
  const posts = await getBlogPosts();
  return post.data.readNext.map(({ id }) => {
    const next = posts.find((candidate) => candidate.id === id);
    if (!next) throw new Error(`${post.id}: readNext "${id}" is missing or a draft`);
    return next;
  });
}

/** A new GitHub issue that already names the post, and the post's edit history. */
export function postLinks(post: BlogPost, url: URL): { issue: string; history: string } {
  if (!post.filePath) throw new Error(`${post.id}: no source file`);

  const issue = new URL(`${REPOSITORY_URL}/issues/new`);
  issue.searchParams.set("title", `Correction: ${post.data.title}`);
  issue.searchParams.set("body", `${url.href}\n\n`);

  return {
    issue: issue.href,
    history: `${REPOSITORY_URL}/commits/main/${post.filePath}`,
  };
}
