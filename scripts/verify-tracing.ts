import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

interface Span {
  traceID: string;
  spanID: string;
  operationName: string;
  startTime: number;
  duration: number;
  references: { refType: string; spanID: string }[];
  tags: { key: string; value: unknown }[];
}

function build() {
  const cache = mkdtempSync(join(tmpdir(), "self-astro-"));
  try {
    // Never forward configured collector credentials to the local listener.
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (key.startsWith("OTEL_")) delete env[key];
    }
    const output = execFileSync("pnpm", ["build"], {
      encoding: "utf8",
      env: {
        ...env,
        SELF_TRACE_CACHE: cache,
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "http://127.0.0.1:14318/v1/traces",
      },
    });
    const id = output.match(/^Build trace: ([a-f0-9]{32})$/m)?.[1];
    assert(id, "Missing build trace ID");
    return id;
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
}

const id = build();
console.log(`http://127.0.0.1:26686/trace/${id}`);
const tag = (span: Span, key: string) => span.tags.find((t) => t.key === key)?.value;
const parent = (span: Span) => span.references.find((r) => r.refType === "CHILD_OF")?.spanID;

function verify(spans: Span[]) {
  function child(name: string, of?: Span) {
    const matches = spans.filter((s) => s.operationName === name && parent(s) === of?.spanID);
    assert.equal(matches.length, 1, `Expected one ${name} under ${of?.operationName ?? "root"}`);
    return matches[0];
  }

  const root = child("build");
  const astro = child("astro.build", child("build.astro", root));
  child("astro.setup", astro);
  child("build.test", root);
  child("contract.html", child("build.contract", root));
  for (const span of spans) {
    assert.equal(span.traceID, id);
    assert(span.duration > 0 && span.startTime > 0, span.operationName);
    assert.notEqual(tag(span, "error"), true, span.operationName);
    if (span === root) continue;
    const owner = spans.find((s) => s.spanID === parent(span));
    assert(owner, `Orphan ${span.operationName}`);
    // Jaeger rounds to microseconds. Separate processes also have separate clock origins.
    assert(span.startTime >= owner.startTime - 1000, span.operationName);
    assert(
      span.startTime + span.duration <= owner.startTime + owner.duration + 1000,
      span.operationName,
    );
  }
  const underAstro = (name: string) =>
    spans.filter((s) => s.operationName === name && parent(s) === astro.spanID);
  assert(underAstro("vite.bundle").some((s) => tag(s, "vite.environment") === "prerender"));
  const pages = underAstro("astro.prerender");
  function page(path: string) {
    const result = pages.find((s) => tag(s, "url.path") === path);
    assert(result, `Missing prerender for ${path}`);
    return result;
  }
  child("blog.collect", page("/"));
  child("blog.collect", page("/rss.xml"));
  page("/404");
  const post = pages.find((s) => /^\/blog\/[^.]+$/.test(String(tag(s, "url.path"))));
  assert(post, "Missing blog post");
  child("blog.render", post);
  page(`${tag(post, "url.path")}.md`);
  const images = underAstro("image.transform");
  assert(images.some((s) => Number(tag(s, "image.output.bytes")) > 0));
  console.log(
    `${spans.length} spans, ${pages.length} routes, ${images.length} transforms, ${root.duration / 1000} ms`,
  );
}

for (let attempt = 0; ; attempt++) {
  const response = await fetch(`http://127.0.0.1:26686/api/traces/${id}`, {
    signal: AbortSignal.timeout(3000),
  });
  try {
    assert(response.ok, `Jaeger returned ${response.status}`);
    const result = await response.json();
    verify(result.data[0].spans);
    break;
  } catch (error) {
    if (attempt >= 20) throw error;
    await delay(250);
  }
}
