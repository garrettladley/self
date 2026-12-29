import { SpanStatusCode, trace, type Attributes, type Span } from "@opentelemetry/api";

export const tracer = trace.getTracer("self");

// Only export a known error class. Never serialize the thrown value, message or stack.
const errorClasses = [
  TypeError,
  RangeError,
  ReferenceError,
  SyntaxError,
  URIError,
  AggregateError,
  Error,
];
export function markFailure(span: Span, error: unknown) {
  const type = errorClasses.find((kind) => error instanceof kind)?.name ?? typeof error;
  span.setAttribute("error.type", type);
  span.addEvent("exception", { "exception.type": type });
  span.setStatus({ code: SpanStatusCode.ERROR });
}

export function traceOperation<T>(
  name: string,
  attributes: Attributes,
  operation: (span: Span) => Promise<T>,
) {
  return tracer.startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await operation(span);
    } catch (error) {
      markFailure(span, error);
      throw error;
    } finally {
      span.end();
    }
  });
}
