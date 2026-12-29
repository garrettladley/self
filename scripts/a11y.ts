import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import process from "node:process";

import AxeBuilder from "@axe-core/playwright";
import { chromium, type BrowserContext } from "playwright";

const baseURL = process.env.A11Y_BASE_URL ?? "http://localhost:4321";
const outputDirectory = resolve(process.env.SITE_OUTPUT_DIR ?? "dist");

function outputFiles(directory = outputDirectory): string[] {
  if (!existsSync(directory)) return [];

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? outputFiles(path) : [path];
  });
}

function routeFromHtml(path: string): string | undefined {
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

function xmlLocations(xml: string): string[] {
  return [...xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map((match) =>
    match[1].trim().replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">"),
  );
}

function sitemapRoutes(): string[] {
  const indexPath = join(outputDirectory, "sitemap-index.xml");
  if (!existsSync(indexPath)) return [];

  const routes: string[] = [];
  for (const sitemapLocation of xmlLocations(readFileSync(indexPath, "utf8"))) {
    let sitemapURL;
    try {
      sitemapURL = new URL(sitemapLocation);
    } catch {
      continue;
    }
    const sitemapPath = join(
      outputDirectory,
      decodeURIComponent(sitemapURL.pathname).replace(/^\/+/, ""),
    );
    if (!existsSync(sitemapPath)) continue;
    for (const pageLocation of xmlLocations(readFileSync(sitemapPath, "utf8"))) {
      try {
        const pageURL = new URL(pageLocation);
        routes.push(pageURL.pathname || "/");
      } catch {
        // A malformed location is reported by the site contract check.
      }
    }
  }
  return routes;
}

function generatedRoutes() {
  const routes = new Set(sitemapRoutes());
  for (const path of outputFiles()) {
    if (extname(path) !== ".html") continue;
    const route = routeFromHtml(path);
    if (route) routes.add(route);
  }
  return [...routes].sort((a, b) => a.localeCompare(b));
}

const routes = generatedRoutes();
if (routes.length === 0) {
  console.error(`no generated routes found in ${outputDirectory}`);
  process.exitCode = 1;
  process.exit();
}

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 375, height: 812 },
];
const browser = await chromium.launch({ headless: true });

async function audit(context: BrowserContext, viewport: string, route: string) {
  const page = await context.newPage();
  const response = await page.goto(new URL(route, baseURL).href, { waitUntil: "networkidle" });

  if (!response?.ok()) {
    return {
      failed: true,
      lines: [`${viewport} ${route}: returned ${response?.status() ?? "no response"}`],
    };
  }

  const { violations } = await new AxeBuilder({ page }).analyze();
  await page.close();

  if (violations.length === 0) {
    return { failed: false, lines: [`${viewport} ${route}: no accessibility violations`] };
  }
  return {
    failed: true,
    lines: [
      `${viewport} ${route}: ${violations.length} accessibility violations`,
      ...violations.map((violation) => `  ${violation.id}: ${violation.help}`),
    ],
  };
}

try {
  for (const { name, width, height } of viewports) {
    const context = await browser.newContext({ viewport: { width, height } });
    const reports = await Promise.all(routes.map((route) => audit(context, name, route)));
    await context.close();

    for (const { failed, lines } of reports) {
      if (failed) process.exitCode = 1;
      for (const line of lines) (failed ? console.error : console.log)(line);
    }
  }
} finally {
  await browser.close();
}
