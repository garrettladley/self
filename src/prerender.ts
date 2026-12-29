import { defineMiddleware } from "astro:middleware";
import { traceOperation } from "./tracing";

export const onRequest = defineMiddleware((context, next) =>
  traceOperation(
    "astro.prerender",
    {
      "url.path": context.url.pathname,
      "http.route": context.routePattern,
    },
    async (span) => {
      const response = await next();
      span.setAttribute("http.response.status_code", response.status);
      return response;
    },
  ),
);
