import { SpanStatusCode } from "@opentelemetry/api";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import process from "node:process";
import { traceOperation } from "../src/tracing.ts";
import { resolveSiteOrigin } from "../src/site/origin.ts";

const outputDirectory = resolve(process.env.SITE_OUTPUT_DIR ?? "dist");
const siteOrigin = new URL(resolveSiteOrigin(process.env));

/** The parts of a JSON-LD node these checks read. */
interface Entity {
  "@id"?: string;
  "@type"?: string;
  "@graph"?: Entity[];
  url?: string;
  mainEntity?: Entity;
  itemListElement?: unknown;
}

interface Page {
  path: string;
  route: string;
}

const failures: string[] = [];

function fail(message: string) {
  failures.push(message);
}

function readOutputFile(path: string): string | undefined {
  try {
    return readFileSync(join(outputDirectory, path), "utf8");
  } catch {
    return undefined;
  }
}

function outputFiles(directory = outputDirectory): string[] {
  if (!existsSync(directory)) return [];

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? outputFiles(path) : [path];
  });
}

function outputRoute(path: string): string | undefined {
  const relativePath = relative(outputDirectory, path).replaceAll("\\", "/");
  if (relativePath === "index.html") return "/";
  if (relativePath === "404.html") return "/404";
  if (relativePath.endsWith("/index.html")) {
    return `/${relativePath.slice(0, -"/index.html".length)}`;
  }
  if (relativePath.endsWith(".html")) {
    return `/${relativePath.slice(0, -".html".length)}`;
  }
  return undefined;
}

function htmlRoutes(): Page[] {
  return outputFiles()
    .filter((path) => extname(path) === ".html")
    .map((path) => ({ path, route: outputRoute(path) }))
    .filter((entry): entry is Page => entry.route !== undefined);
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function xmlValues(xml: string, tag: string): string[] {
  const values: string[] = [];
  const pattern = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "gi");
  for (const match of xml.matchAll(pattern)) {
    values.push(decodeXml(match[1].trim()));
  }
  return values;
}

function attributes(tag: string): Partial<Record<string, string>> {
  const values: Partial<Record<string, string>> = {};
  const pattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  for (const match of tag.matchAll(pattern)) {
    values[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return values;
}

function htmlReferences(html: string): string[] {
  const references: string[] = [];
  for (const match of html.matchAll(/<[a-z][^>]*>/gi)) {
    const tagAttributes = attributes(match[0]);
    for (const name of ["href", "src", "action", "cite", "poster", "data"]) {
      const value = tagAttributes[name];
      if (value) references.push(value);
    }
  }
  return references;
}

function canonicalLinks(html: string): string[] {
  const links: string[] = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if (attrs.rel?.split(/\s+/).includes("canonical") && attrs.href) {
      links.push(attrs.href);
    }
  }
  return links;
}

function routeCandidates(pathname: string): string[] {
  let path = decodeURIComponent(pathname);
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.includes("\\") || path.split("/").includes("..")) return [];

  const cleanPath = path.replace(/^\/+/, "");
  if (!cleanPath) return [join(outputDirectory, "index.html")];

  const candidates = [join(outputDirectory, cleanPath)];
  if (path.endsWith("/")) {
    candidates.push(join(outputDirectory, cleanPath, "index.html"));
    candidates.push(join(outputDirectory, `${cleanPath.slice(0, -1)}.html`));
  } else if (!extname(cleanPath)) {
    candidates.push(join(outputDirectory, cleanPath, "index.html"));
    candidates.push(join(outputDirectory, `${cleanPath}.html`));
  }
  return candidates;
}

function generatedPath(pathname: string): string | undefined {
  return routeCandidates(pathname).find(
    (path) => existsSync(path) && !statSync(path).isDirectory(),
  );
}

function fragmentExists(path: string, hash: string): boolean {
  if (!hash || !path || extname(path) !== ".html") return true;
  const fragment = decodeURIComponent(hash.slice(1));
  const html = readFileSync(path, "utf8");
  const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:id|name)=["']${escaped}["']`, "i").test(html);
}

function checkReference(reference: string, sourceUrl: URL, sourceDescription: string) {
  const value = reference.trim();
  if (!value || value.startsWith("#")) return;

  let url: URL;
  try {
    url = new URL(value, sourceUrl);
  } catch {
    fail(`${sourceDescription}: invalid URL ${JSON.stringify(value)}`);
    return;
  }

  if (url.protocol === "mailto:" || url.protocol === "tel:") return;
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (url.origin !== siteOrigin.origin) return;

  const target = generatedPath(url.pathname);
  if (!target) {
    fail(`${sourceDescription}: broken internal reference ${url.href}`);
    return;
  }
  if (!fragmentExists(target, url.hash)) {
    fail(`${sourceDescription}: missing fragment ${url.href}`);
  }
  const targetRoute = outputRoute(target);
  if (
    targetRoute &&
    extname(target) === ".html" &&
    targetRoute !== "/" &&
    url.pathname.endsWith("/")
  ) {
    fail(`${sourceDescription}: page reference must be slashless ${url.href}`);
  }
}

function sourceUrlForRoute(route: string): URL {
  return new URL(route, siteOrigin);
}

function checkHtmlDocuments(routes: Page[]) {
  for (const { path, route } of routes) {
    const html = readFileSync(path, "utf8");
    const sourceUrl = sourceUrlForRoute(route);
    const canonical = canonicalLinks(html);

    if (
      process.env.VERCEL_ENV === "preview" &&
      ![...html.matchAll(/<meta\b[^>]*>/gi)].some((match) => {
        const attrs = attributes(match[0]);
        return (
          attrs.name?.toLowerCase() === "robots" &&
          attrs.content
            ?.toLowerCase()
            .split(/[\s,]+/)
            .includes("noindex")
        );
      })
    ) {
      fail(`${route}: preview page is missing robots noindex`);
    }

    if (canonical.length !== 1) {
      fail(`${route}: expected exactly one canonical URL, found ${canonical.length}`);
    } else {
      const expected = sourceUrl.href;
      let actual;
      try {
        actual = new URL(canonical[0], sourceUrl).href;
      } catch {
        fail(`${route}: invalid canonical URL ${JSON.stringify(canonical[0])}`);
      }
      if (actual && actual !== expected) {
        fail(`${route}: canonical URL is ${actual}; expected ${expected}`);
      }
      checkReference(canonical[0], sourceUrl, `${route} canonical`);
    }

    for (const reference of htmlReferences(html)) {
      checkReference(reference, sourceUrl, route);
    }
  }
}

function checkStructuredData(routes: Page[]) {
  const expectedPersonId = new URL("/#person", siteOrigin).href;
  const pageTypes: Partial<Record<string, string>> = {
    "/": "ProfilePage",
    "/projects": "CollectionPage",
    "/library": "CollectionPage",
  };

  for (const { path, route } of routes) {
    const html = readFileSync(path, "utf8");
    const documents: Entity[] = [];
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (attributes(match[1]).type !== "application/ld+json") continue;
      try {
        documents.push(JSON.parse(match[2]));
      } catch {
        fail(`${route}: invalid JSON-LD`);
      }
    }

    if (route === "/404") {
      if (documents.length > 0) fail("/404: must not describe a content page with JSON-LD");
      continue;
    }

    const entities = documents.flatMap((document) => document["@graph"] ?? [document]);
    const people = entities.filter((entity) => entity["@type"] === "Person");
    if (people.length !== 1 || people[0]["@id"] !== expectedPersonId) {
      fail(`${route}: expected one Person with @id ${expectedPersonId}`);
    }

    const expectedType = pageTypes[route] ?? "WebPage";
    const pages = entities.filter((entity) =>
      ["WebPage", "ProfilePage", "CollectionPage"].includes(entity["@type"] ?? ""),
    );
    const page = pages[0];
    if (pages.length !== 1 || page["@type"] !== expectedType) {
      fail(`${route}: expected one ${expectedType}`);
    }
    if (page?.url !== sourceUrlForRoute(route).href) {
      fail(`${route}: structured page URL must match its canonical URL`);
    }
    if (expectedType === "ProfilePage" && page?.mainEntity?.["@id"] !== expectedPersonId) {
      fail(`${route}: profile mainEntity must reference ${expectedPersonId}`);
    }

    function checkAuthors(value: unknown) {
      if (!value || typeof value !== "object") return;
      if ("author" in value && (value.author as Entity | null)?.["@id"] !== expectedPersonId) {
        fail(`${route}: author must reference ${expectedPersonId}`);
      }
      for (const child of Object.values(value)) checkAuthors(child);
    }
    checkAuthors(documents);

    const websites = entities.filter((entity) => entity["@type"] === "WebSite");
    if (websites.length !== (route === "/" ? 1 : 0)) {
      fail(`${route}: WebSite JSON-LD belongs on the home page only`);
    }

    if (route === "/projects") {
      const list = entities.find((entity) => entity["@type"] === "ItemList");
      if (!list || !Array.isArray(list.itemListElement) || list.itemListElement.length === 0) {
        fail("/projects: missing project ItemList");
      } else if (page?.mainEntity?.["@id"] !== list["@id"]) {
        fail("/projects: collection mainEntity must reference its ItemList");
      }
    }
  }
}

function checkSitemap(routes: Page[]): string[] {
  const indexXml = readOutputFile("sitemap-index.xml");
  if (!indexXml) {
    fail("missing dist/sitemap-index.xml");
    return [];
  }

  const sitemapUrls = xmlValues(indexXml, "loc");
  if (sitemapUrls.length === 0) fail("sitemap-index.xml has no sitemap locations");

  const sitemapRoutes: string[] = [];
  for (const sitemapUrl of sitemapUrls) {
    let url;
    try {
      url = new URL(sitemapUrl);
    } catch {
      fail(`sitemap-index.xml: invalid sitemap location ${sitemapUrl}`);
      continue;
    }
    if (url.origin !== siteOrigin.origin) {
      fail(`sitemap-index.xml: external sitemap location ${sitemapUrl}`);
      continue;
    }

    const sitemapPath = generatedPath(url.pathname);
    if (!sitemapPath || extname(sitemapPath) !== ".xml") {
      fail(`sitemap-index.xml: missing sitemap file ${sitemapUrl}`);
      continue;
    }
    const xml = readFileSync(sitemapPath, "utf8");
    for (const pageUrl of xmlValues(xml, "loc")) {
      let page;
      try {
        page = new URL(pageUrl);
      } catch {
        fail(`${relative(outputDirectory, sitemapPath)}: invalid page location ${pageUrl}`);
        continue;
      }
      if (page.origin !== siteOrigin.origin) {
        fail(`${relative(outputDirectory, sitemapPath)}: external page location ${pageUrl}`);
        continue;
      }
      if (page.pathname !== "/" && page.pathname.endsWith("/")) {
        fail(
          `${relative(outputDirectory, sitemapPath)}: page location must be slashless ${pageUrl}`,
        );
      }
      const target = generatedPath(page.pathname);
      if (!target || extname(target) !== ".html") {
        fail(`${relative(outputDirectory, sitemapPath)}: broken page location ${pageUrl}`);
        continue;
      }
      sitemapRoutes.push(page.pathname);
    }
  }

  const uniqueSitemapRoutes = new Set(sitemapRoutes);
  if (uniqueSitemapRoutes.size !== sitemapRoutes.length) {
    fail("sitemap contains duplicate page locations");
  }

  const expectedRoutes = routes.map((entry) => entry.route).filter((route) => route !== "/404");
  const missing = expectedRoutes.filter((route) => !uniqueSitemapRoutes.has(route));
  if (missing.length > 0) {
    fail(`sitemap is missing generated routes: ${missing.join(", ")}`);
  }
  return [...uniqueSitemapRoutes];
}

function checkRobots() {
  const robots = readOutputFile("robots.txt");
  if (!robots) {
    fail("missing dist/robots.txt");
    return;
  }
  const expectedSitemap = new URL("/sitemap-index.xml", siteOrigin).href;
  const sitemapLine = robots.match(/^Sitemap:\s*(\S+)\s*$/im)?.[1];
  if (sitemapLine !== expectedSitemap) {
    fail(`robots.txt: expected Sitemap: ${expectedSitemap}`);
  }
  if (!/^User-agent:\s*\*\s*$/im.test(robots)) {
    fail("robots.txt: missing User-agent: * entry");
  }
  checkReference(sitemapLine ?? "", new URL("/robots.txt", siteOrigin), "robots.txt");
}

function checkRss() {
  const rss = readOutputFile("rss.xml");
  if (!rss) {
    fail("missing dist/rss.xml");
    return;
  }
  if (!/<rss\b[^>]*>[\s\S]*<channel>/i.test(rss)) {
    fail("rss.xml: missing RSS channel");
  }

  const rssUrl = new URL("/rss.xml", siteOrigin).href;
  const selfUrl = rss.match(/<atom:link\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
  if (selfUrl !== rssUrl) fail(`rss.xml: expected atom self URL ${rssUrl}`);
  const channelLink = xmlValues(rss, "link")[0];
  let channelUrl;
  try {
    channelUrl = new URL(channelLink);
  } catch {
    fail(`rss.xml: invalid channel link ${channelLink}`);
  }
  if (channelUrl && (channelUrl.origin !== siteOrigin.origin || channelUrl.pathname !== "/")) {
    fail(`rss.xml: expected channel link at ${siteOrigin.origin}`);
  }

  for (const link of xmlValues(rss, "link").slice(1)) {
    checkReference(link, new URL("/rss.xml", siteOrigin), "rss.xml item");
  }
  checkReference(selfUrl ?? "", new URL("/rss.xml", siteOrigin), "rss.xml");
}

// The /blog redirect only stands in until a post is published.
function checkBlogRedirect(hasBlogRoute: boolean) {
  const vercelConfig: {
    routes: { src: string; has?: unknown; headers?: { Location?: string } }[];
  } = JSON.parse(readFileSync(resolve("vercel.json"), "utf8"));
  const redirectsBlog = vercelConfig.routes.some(
    (route) => !route.has && route.headers?.Location && new RegExp(route.src).test("/blog"),
  );
  if (hasBlogRoute && redirectsBlog) {
    fail("vercel.json redirects /blog, which hides the generated page; remove that route");
  }
}

// Every post has a Markdown version at its URL plus .md, linked from the page and llms.txt.
function checkPostMarkdown(routes: Page[]) {
  const llms = readOutputFile("llms.txt") ?? "";

  for (const { path, route } of routes) {
    if (!route.startsWith("/blog/")) continue;

    const url = sourceUrlForRoute(`${route}.md`).href;
    if (!readOutputFile(`${route}.md`)?.trim()) {
      fail(`${route}: missing Markdown version ${route}.md`);
      continue;
    }

    const isLinked = [...readFileSync(path, "utf8").matchAll(/<link\b[^>]*>/gi)].some((match) => {
      const { rel, type, href } = attributes(match[0]);
      return rel === "alternate" && type === "text/markdown" && href === url;
    });
    if (!isLinked) fail(`${route}: missing alternate link to ${url}`);
    if (!llms.includes(`](${url})`)) fail(`llms.txt: missing link to ${url}`);
  }
}

function checkLlms(hasBlogRoute: boolean) {
  const llms = readOutputFile("llms.txt");
  if (!llms) {
    fail("missing dist/llms.txt");
    return;
  }

  const sourceUrl = new URL("/llms.txt", siteOrigin);
  const links = [...llms.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map((match) => match[1]);
  for (const link of links) checkReference(link, sourceUrl, "llms.txt");

  if (!hasBlogRoute) {
    const hasWritingLink = links.some((link) => {
      try {
        const url = new URL(link, sourceUrl);
        return url.origin === siteOrigin.origin && url.pathname === "/blog";
      } catch {
        return false;
      }
    });
    if (hasWritingLink) {
      fail("llms.txt advertises /blog even though no blog route was generated");
    }
  }
}

function check<T>(name: string, run: () => T) {
  return traceOperation(name, {}, async (span) => {
    const before = failures.length;
    const result = run();
    const issues = failures.length - before;
    span.setAttribute("site.issues", issues);
    if (issues) span.setStatus({ code: SpanStatusCode.ERROR });
    return result;
  });
}

const routes = await check("contract.routes", () => {
  const pages = htmlRoutes();
  if (!pages.length) fail(`no generated HTML files found in ${outputDirectory}`);
  return pages;
});

await check("contract.html", () => checkHtmlDocuments(routes));
await check("contract.structured_data", () => checkStructuredData(routes));
const sitemapRoutes = await check("contract.sitemap", () => checkSitemap(routes));
await check("contract.robots", checkRobots);
await check("contract.rss", checkRss);
const hasBlogRoute = sitemapRoutes.some((route) => route === "/blog" || route.startsWith("/blog/"));
await check("contract.llms", () => checkLlms(hasBlogRoute));
await check("contract.markdown", () => checkPostMarkdown(routes));
await check("contract.redirect", () => checkBlogRedirect(hasBlogRoute));

if (failures.length > 0) {
  console.error(`site contract failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `site contract passed: ${routes.length} HTML routes, ${sitemapRoutes.length} sitemap routes`,
  );
}
