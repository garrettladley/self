import assert from "node:assert/strict";
import { test } from "node:test";
import { context, propagation, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import { traceOperation } from "../src/tracing.ts";
import { traceEnv } from "./build-tracing.ts";

test("operations preserve context and report failures without messages or stacks", async () => {
  const exporter = new InMemorySpanExporter();
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
  trace.setGlobalTracerProvider(provider);
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  try {
    class PrivateError extends TypeError {}
    const error = new PrivateError("private input");
    error.name = "private input";
    await traceOperation("parent", {}, async (span) => {
      const { traceId, spanId } = span.spanContext();
      assert.equal(traceEnv().TRACEPARENT, `00-${traceId}-${spanId}-01`);
      await assert.rejects(
        traceOperation("child", {}, async () => {
          throw error;
        }),
        error,
      );
    });
    await provider.forceFlush();
    const [child, parent] = exporter.getFinishedSpans();
    assert.equal(child.parentSpanContext?.spanId, parent.spanContext().spanId);
    assert.equal(parent.status.code, SpanStatusCode.UNSET);
    assert.equal(child.status.code, SpanStatusCode.ERROR);
    assert.equal(child.attributes["error.type"], "TypeError");
    assert.deepEqual(child.events[0].attributes, { "exception.type": "TypeError" });
    assert.equal(child.status.message, undefined);
  } finally {
    await provider.shutdown();
    trace.disable();
    context.disable();
    propagation.disable();
  }
});
