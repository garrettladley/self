/**
 * Renders every card, src/cards/<post>/<card>.ts, to a still and a looping video beside the posts.
 * Modules only one card needs go a level deeper, in src/cards/<post>/<card>/.
 *
 *   pnpm cards                                  every card
 *   pnpm cards idle-gpu-economics/coasts       one card
 *
 * Needs an ffmpeg with libx264, on the PATH or named by FFMPEG.
 */
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { dirname, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { DrawCard } from "../src/cards/card.ts";

declare global {
  interface Window {
    /** Draws the current card at `t` and returns it as a base64 PNG. */
    drawFrame(t: number): string;
  }
}

const source = fileURLToPath(new URL("../src/", import.meta.url));
const output = resolve(source, "content/blog/cards");
const origin = "http://cards.localhost";
const ffmpeg = process.env.FFMPEG ?? "ffmpeg";

const only = process.argv.slice(2);
const all = (await readdir(resolve(source, "cards"), { recursive: true }))
  .map((file) => file.replaceAll(sep, "/"))
  .filter((file) => /^[^/]+\/[^/]+\.ts$/.test(file))
  .map((file) => file.slice(0, -".ts".length));
const unknown = only.filter((name) => !all.includes(name));
if (unknown.length > 0) {
  throw new Error(`No such card: ${unknown.join(", ")}. Cards: ${all.join(", ")}`);
}

/** Pipes PNG frames into an H.264 file that starts playing before it finishes loading. */
function encoder(path: string, fps: number) {
  const child = spawn(
    ffmpeg,
    [
      ...["-loglevel", "error", "-y", "-f", "image2pipe", "-c:v", "png", "-framerate", `${fps}`],
      ...["-i", "-", "-an"],
      ...["-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv420p"],
      ...["-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", "20"],
      ...["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "iec61966-2-1"],
      ...["-movflags", "+faststart", path],
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = new Promise<void>((finish, fail) => {
    child.on("error", fail);
    child.stdin.on("error", fail);
    child.on("close", (code) => (code === 0 ? finish() : fail(new Error(`ffmpeg exited ${code}`))));
  });
  // Awaited in finish(); this keeps an early failure from being reported as unhandled.
  done.catch(() => {});
  return {
    async write(frame: Buffer) {
      if (!child.stdin.write(frame)) await Promise.race([once(child.stdin, "drain"), done]);
    },
    finish() {
      child.stdin.end();
      return done;
    },
  };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  // Serves src/ to the page with the types stripped, so cards can import from anywhere in it.
  await page.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({ contentType: "text/html", body: "<canvas>" });
    if (pathname.endsWith(".woff2")) {
      return route.fulfill({ body: await readFile(resolve(source, `.${pathname}`)) });
    }
    const code = await readFile(resolve(source, `.${pathname}`), "utf8");
    return route.fulfill({ contentType: "text/javascript", body: stripTypeScriptTypes(code) });
  });

  for (const name of only.length > 0 ? only : all) {
    await page.goto(origin);
    const { fps, frames } = await page.evaluate(async (name) => {
      // These are paths on the page's own origin, which the type checker can't follow.
      const load = (path: string) => import(`/cards/${path}.ts`);
      const { WIDTH, HEIGHT, FPS, SECONDS }: typeof import("../src/cards/card.ts") =
        await load("card");
      const { draw }: { draw: DrawCard } = await load(name);
      const font = new FontFace("Geist", "url(/assets/fonts/geist-latin-wght-normal.woff2)", {
        weight: "100 900",
      });
      document.fonts.add(await font.load());
      const canvas = document.querySelector("canvas")!;
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const ctx = canvas.getContext("2d")!;
      window.drawFrame = (t) => {
        ctx.reset();
        draw(ctx, t);
        return canvas.toDataURL("image/png").split(",")[1];
      };
      return { fps: FPS, frames: FPS * SECONDS };
    }, name);

    const path = resolve(output, name);
    await mkdir(dirname(path), { recursive: true });
    const video = encoder(`${path}.mp4`, fps);
    for (let n = 0; n < frames; n++) {
      const frame = Buffer.from(
        await page.evaluate((t) => window.drawFrame(t), n / frames),
        "base64",
      );
      if (n === 0) await writeFile(`${path}.png`, frame);
      await video.write(frame);
    }
    await video.finish();
    console.log(`Rendered ${name}`);
  }
} finally {
  await browser.close();
}
