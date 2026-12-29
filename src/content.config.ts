import { defineCollection, reference } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { blogPostId, blogSlugs } from "./data/blog-files";

const BLOG = "./src/content/blog";

const blog = defineCollection({
  loader: glob({
    pattern: "*.mdx",
    base: BLOG,
    generateId: ({ entry }) => blogPostId(entry),
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date(),
      updatedDate: z.coerce.date().optional(),
      tags: z.array(z.string()).default([]),
      draft: z.boolean().default(false),
      /** Slugs of posts to suggest at the end. `reference` alone only logs a missing one. */
      readNext: z
        .array(
          reference("blog").refine(
            ({ id }) => blogSlugs(BLOG).has(id),
            "No blog post has this slug",
          ),
        )
        .default([]),
      /** Required: the still and looping video shown in the list of posts and in link previews. */
      card: z.object({
        image: image(),
        video: z
          .string()
          .regex(/^\.\/cards\/.+\.mp4$/, "Card videos are .mp4 files in ./cards/")
          .refine((path) => existsSync(resolve(BLOG, path)), "Card video not found"),
        alt: z.string().min(1),
      }),
    }),
});

export const collections = { blog };
