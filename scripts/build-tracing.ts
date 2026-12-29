import { context, propagation, ROOT_CONTEXT, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";

export function traceEnv() {
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  return { TRACEPARENT: carrier.traceparent, TRACESTATE: carrier.tracestate };
}

export async function withTracing(run: () => Promise<void>, inherit = false) {
  const env = process.env;
  if (!env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT && !env.OTEL_EXPORTER_OTLP_ENDPOINT) return run();

  const provider = new TracerProvider({
    resource: resourceFromAttributes({
      "service.name": "self",
      "deployment.environment.name": env.VERCEL_ENV ?? "local",
      "service.version": env.VERCEL_GIT_COMMIT_SHA,
    }),
    spanProcessors: [
      new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ timeoutMillis: 5000 }) }),
    ],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);
  const parent = inherit
    ? propagation.extract(ROOT_CONTEXT, {
        traceparent: env.TRACEPARENT,
        tracestate: env.TRACESTATE,
      })
    : ROOT_CONTEXT;
  try {
    await context.with(parent, run);
  } finally {
    await provider.shutdown().catch(() => console.warn("Could not export build traces"));
  }
}
