import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { defineHastPlugin, type HastNode } from "satteri";

const FAVICON_DIRECTORY = new URL("../../public/favicons/", import.meta.url);
const FAVICON_PIXELS = 64;

/** Every host linked so far. After a build that is every post, drafts included. */
const favicons = new Map<string, Promise<string | undefined>>();

function faviconName(host: string): string {
  return `${host.replace(/^www\./, "")}.png`;
}

/**
 * Favicons are saved to public/ the first time a host is linked, then committed,
 * so readers never request one from a third party and builds work offline.
 */
async function saveFavicon(host: string): Promise<string | undefined> {
  const name = faviconName(host);
  const file = fileURLToPath(new URL(name, FAVICON_DIRECTORY));
  const src = `/favicons/${name}`;
  if (existsSync(file)) return src;

  try {
    // nfrp=2 makes a missing favicon an error rather than a placeholder globe.
    const url = new URL(
      "https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&nfrp=2",
    );
    url.searchParams.set("url", `http://${host}`);
    url.searchParams.set("size", String(FAVICON_PIXELS));

    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const type = response.headers.get("content-type");
    if (type !== "image/png") throw new Error(`unexpected type ${type}`);

    await mkdir(FAVICON_DIRECTORY, { recursive: true });
    await writeFile(file, new Uint8Array(await response.arrayBuffer()));
    return src;
  } catch (error) {
    console.warn(`[external-links] no favicon for ${host}: ${error}`);
    return undefined;
  }
}

function faviconFor(host: string): Promise<string | undefined> {
  let favicon = favicons.get(host);
  if (!favicon) {
    favicon = saveFavicon(host);
    favicons.set(host, favicon);
  }
  return favicon;
}

/**
 * Puts the destination's favicon in front of external Markdown links.
 * https://docs.astro.build/en/recipes/external-links/
 */
export function hastExternalLinks(siteOrigin: string) {
  return defineHastPlugin({
    name: "hast-external-links",
    element: {
      filter: ["a"],
      async visit(node, context) {
        const href = node.properties.href;
        if (typeof href !== "string" || !/^https?:\/\//i.test(href)) return;

        const url = new URL(href);
        if (url.origin === siteOrigin) return;

        const src = await faviconFor(url.hostname);
        if (!src) return;

        const icon: Extract<HastNode, { type: "element" }> = {
          type: "element",
          tagName: "img",
          properties: { className: ["favicon"], src, alt: "", width: 16, height: 16 },
          children: [],
        };

        const [first, ...rest] = node.children;
        if (first?.type !== "text") {
          context.prependChild(node, icon);
          return;
        }

        // Hold the icon to the first character so it can't be stranded at a line
        // end, while long bare URLs can still wrap.
        const [initial = ""] = first.value;
        context.setField(node, "children", [
          {
            type: "element",
            tagName: "span",
            properties: { className: ["whitespace-nowrap"] },
            children: [icon, { type: "text", value: initial }],
          },
          { type: "text", value: first.value.slice(initial.length) },
          ...rest,
        ]);
      },
    },
  });
}

/** Deletes favicons no post links to anymore, from public/ and the build output. */
export function pruneFavicons(): AstroIntegration {
  return {
    name: "prune-favicons",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const used = new Set([...favicons.keys()].map(faviconName));

        for (const directory of [FAVICON_DIRECTORY, new URL("favicons/", dir)]) {
          if (!existsSync(directory)) continue;
          for (const name of await readdir(directory)) {
            if (!name.endsWith(".png") || used.has(name)) continue;
            await rm(new URL(name, directory));
            logger.info(`removed unused ${fileURLToPath(new URL(name, directory))}`);
          }
        }
      },
    },
  };
}
