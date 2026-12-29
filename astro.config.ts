import process from "node:process";
import { fileURLToPath } from "node:url";
import { defineConfig, envField } from "astro/config";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";

import { satteri } from "@astrojs/markdown-satteri";
import mdx from "@astrojs/mdx";
import { blogLastModified } from "./src/data/blog-files.ts";
import { hastExternalLinks, pruneFavicons } from "./src/markdown/external-links.ts";
import { mdastRequireMarkdownForm } from "./src/markdown/plain-markdown.ts";
import { mdastReadingTimePlugin } from "./src/markdown/reading-time.ts";
import { resolveSiteOrigin } from "./src/site/origin.ts";

const blogDirectory = fileURLToPath(new URL("./src/content/blog", import.meta.url));
const lastModified = blogLastModified(blogDirectory);
const siteOrigin = resolveSiteOrigin(process.env);
const site = new URL(siteOrigin);

// https://astro.build/config
export default defineConfig({
  site: siteOrigin,
  server: site.hostname === "localhost" ? { port: Number(site.port || 80) } : {},
  output: "static",
  adapter: vercel(),
  trailingSlash: "never",
  integrations: [
    sitemap({
      serialize(item) {
        const url = new URL(item.url);
        if (url.pathname !== "/") {
          url.pathname = url.pathname.replace(/\/+$/, "");
        }
        const lastmod = lastModified.get(url.pathname);
        return { ...item, url: url.href, ...(lastmod && { lastmod }) };
      },
    }),
    mdx(),
    pruneFavicons(),
  ],
  env: {
    schema: {
      PUBLIC_POSTHOG_PROJECT_TOKEN: envField.string({
        context: "client",
        access: "public",
        optional: true,
      }),
      PUBLIC_POSTHOG_HOST: envField.string({
        context: "client",
        access: "public",
        optional: true,
      }),
    },
  },
  markdown: {
    processor: satteri({
      // Geist has this arrow. It lacks the default one, which can also show up as an emoji.
      features: { gfm: { footnotes: { label: "Notes", backContent: "↑" } } },
      mdastPlugins: [mdastRequireMarkdownForm, mdastReadingTimePlugin],
      hastPlugins: [hastExternalLinks(siteOrigin)],
    }),
    shikiConfig: {
      // Light-only site: github-light colors on our own surface panel.
      // defaultColor:false emits the color as a CSS var so our surface bg wins.
      themes: {
        light: "github-light",
        dark: "github-light",
      },
      defaultColor: false,
      wrap: true,
    },
  },
  prefetch: {
    prefetchAll: true,
  },
  vite: {
    // Static URLs already include the port when preview starts.
    preview: { strictPort: true },
    plugins: [tailwindcss()],
  },
});
