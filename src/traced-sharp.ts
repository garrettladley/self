import sharp from "astro/assets/services/sharp";
import { traceOperation } from "./tracing";

export default {
  ...sharp,
  transform(input, options, config, logger) {
    return traceOperation(
      "image.transform",
      {
        "image.format": options.format,
        "image.width": options.width,
        "image.input.bytes": input.byteLength,
      },
      async (span) => {
        const result = await sharp.transform(input, options, config, logger);
        span.setAttribute("image.output.bytes", result.data.byteLength);
        return result;
      },
    );
  },
} satisfies typeof sharp;
