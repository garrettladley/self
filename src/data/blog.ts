import { getCollection, type CollectionEntry } from "astro:content";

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
