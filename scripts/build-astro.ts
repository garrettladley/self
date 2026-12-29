import { context, type Span } from "@opentelemetry/api";
import { build, type AstroIntegration } from "astro";
import { markFailure, traceOperation, tracer } from "../src/tracing.ts";
import { withTracing } from "./build-tracing.ts";

function instrumentation(buildSpan: Span, setup: Span): AstroIntegration {
  return {
    name: "self-tracing",
    hooks: {
      "astro:config:setup": ({ addMiddleware }) => {
        addMiddleware({
          entrypoint: new URL("../src/prerender.ts", import.meta.url),
          order: "pre",
        });
      },
      "astro:build:start": () => setup.end(),
      "astro:build:done": ({ pages }) => {
        buildSpan.setAttribute("astro.pages", pages.length);
      },
    },
  };
}

async function buildSite(span: Span) {
  // The exporter has read its headers. Keep them out of Astro and Vite.
  delete process.env.OTEL_EXPORTER_OTLP_HEADERS;
  delete process.env.OTEL_EXPORTER_OTLP_TRACES_HEADERS;
  const parent = context.active();
  const setup = tracer.startSpan("astro.setup");
  const bundles = new Map<string, Span>();
  try {
    await build({
      cacheDir: process.env.SELF_TRACE_CACHE,
      image: { service: { entrypoint: "./src/traced-sharp.ts" } },
      integrations: [instrumentation(span, setup)],
      vite: {
        plugins: [
          {
            name: "trace-bundle",
            buildStart() {
              // Astro also starts a Vite dev server during content sync.
              if (setup.isRecording()) return;
              const name = this.environment.name;
              const attributes = { "vite.environment": name };
              bundles.set(name, tracer.startSpan("vite.bundle", { attributes }, parent));
            },
            buildEnd(error) {
              const name = this.environment.name;
              const bundle = bundles.get(name);
              if (!bundle) return;
              if (error) markFailure(bundle, error);
              bundle.end();
              bundles.delete(name);
            },
          },
        ],
      },
    });
  } catch (error) {
    for (const pending of [setup, ...bundles.values()]) {
      if (!pending.isRecording()) continue;
      markFailure(pending, error);
      pending.end();
    }
    throw error;
  }
}

// The programmatic API lets us await shutdown even when Astro fails before build:done.
await withTracing(() => traceOperation("astro.build", {}, buildSite), true);
