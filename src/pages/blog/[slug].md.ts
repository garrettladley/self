import type { APIRoute, GetStaticPaths } from "astro";
import { AUTHOR } from "../../consts";
import { getBlogPosts, type BlogPost } from "../../data/blog";
import { mdxToMarkdown } from "../../markdown/plain-markdown";
import { getSiteUrl } from "../../site/url";

const images = import.meta.glob<string>(
  [
    "../../content/blog/**/*.{avif,gif,jpeg,jpg,png,svg,webp}",
    // Cards aren't part of a post's body.
    "!../../content/blog/cards/**",
  ],
  { eager: true, query: "?url", import: "default" },
);

export const getStaticPaths = (async () => {
  const posts = await getBlogPosts();
  return posts.map((post) => ({ params: { slug: post.id }, props: { post } }));
}) satisfies GetStaticPaths;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const GET: APIRoute<{ post: BlogPost }> = (context) => {
  const { post } = context.props;
  const { title, description, pubDate, updatedDate, tags } = post.data;
  const site = getSiteUrl(context);

  // Readers of this file have no page to resolve relative URLs against.
  const absolute = (url: string) => {
    if (url.startsWith("#") || URL.canParse(url)) return url;
    if (url.startsWith("/")) return new URL(url, site).href;
    const image = images[`../../content/blog/${url.replace(/^\.\//, "")}`];
    if (!image) throw new Error(`${post.id}: can't resolve ${url}`);
    return new URL(image, site).href;
  };

  // JSON strings and arrays are valid YAML.
  const frontmatter = [
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    `author: ${JSON.stringify(AUTHOR)}`,
    `url: ${new URL(`/blog/${post.id}`, site).href}`,
    `published: ${isoDate(pubDate)}`,
    ...(updatedDate ? [`updated: ${isoDate(updatedDate)}`] : []),
    `tags: ${JSON.stringify(tags)}`,
  ].join("\n");

  const body = mdxToMarkdown(post.body ?? "", absolute);
  return new Response(`---\n${frontmatter}\n---\n\n# ${title}\n\n${body}`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
