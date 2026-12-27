// Run after PUBLIC_POSTHOG_PROJECT_TOKEN=phc_mock pnpm build. No requests leave Chromium.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { statSync } from "node:fs";

type Capture = [event: string, properties?: Record<string, unknown>];

declare global {
  interface Window {
    calls: Capture[];
  }
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const site = "https://example.test";
  const post = "/blog/idle-gpu-economics";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const path =
      "dist" + url.pathname + ([post, "/blog"].includes(url.pathname) ? "/index.html" : "");
    if (url.origin === site && statSync(path, { throwIfNoEntry: false })?.isFile())
      return route.fulfill({ path });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.__posthog_initialized = true;
    window.calls = [];
    window.posthog = { capture: (...args) => window.calls.push(args) };
  });
  await page.clock.install();
  await page.goto(site + post);
  const events = async (name: string) =>
    page.evaluate(
      (name) =>
        window.calls.filter(([event]) => event === name).map(([, properties]) => properties ?? {}),
      name,
    );
  const view = "blog_post_viewed";
  const read = "blog_post_read";
  const used = "blog_interactive_used";
  const views = await events(view);
  assert.equal(views.length, 1);
  assert.equal(views[0].slug, "idle-gpu-economics");
  const interactives = views[0].interactives;
  assert.ok(Array.isArray(interactives));
  assert.equal(interactives.length, 3);
  const outbound = await page.evaluate(() => {
    document.addEventListener("click", (e) => e.preventDefault());
    const links = [...document.querySelectorAll<HTMLAnchorElement>("article a[href]")];
    links.forEach((a) => a.click());
    return links
      .filter((a) => a.origin !== location.origin && /^https?:$/.test(a.protocol))
      .map((a) => a.getAttribute("href"));
  });
  assert.ok(outbound.length);
  assert.deepEqual(
    (await events("external_link_clicked")).map((event) => event.href),
    outbound,
  );

  // Idle time and reaching the end alone are insufficient.
  await page.clock.fastForward(45000);
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await page.keyboard.press("End");
  assert.equal((await events(read)).length, 0);
  await page.clock.fastForward(8000);
  assert.equal((await events(read)).length, 0);
  await page.keyboard.press("End");
  await page.clock.fastForward(16000);
  assert.equal((await events(read)).length, 1);

  // Previewing a chart should not count. Multiple controls count once.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("[data-track]")) {
      el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
    }
  });
  assert.equal((await events(used)).length, 0);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("[data-track]")) {
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    }
    for (const el of document.querySelectorAll("figure input"))
      el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const figures = await events(used);
  assert.deepEqual(figures.map((e) => e.interactive).sort(), interactives.sort());
  assert.ok(figures.every((e) => e.blog_visit_id === views[0].blog_visit_id));

  // Astro reuses the document on history navigation.
  await page.goto(site + "/blog");
  await page
    .locator('a[href="' + post + '"]')
    .first()
    .click();
  await page.waitForFunction(() => window.calls.length === 1);
  await page.locator("figure input[type=range]").first().focus();
  await page.keyboard.press("ArrowRight");
  assert.equal((await events(used)).length, 1);
  await page.goBack();
  await page.waitForSelector("[data-card-trigger]");
  await page.goForward();
  await page.waitForFunction(() => window.calls.length === 3);
  const next = await events(view);
  assert.equal(next.length, 2);
  assert.notEqual(next[0].blog_visit_id, next[1].blog_visit_id);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
