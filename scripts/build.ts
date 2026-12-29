import { spawn } from "node:child_process";
import { constants } from "node:os";
import { traceOperation } from "../src/tracing.ts";
import { traceEnv, withTracing } from "./build-tracing.ts";

function run(name: string, command: string, args: string[]) {
  return traceOperation(name, { "process.executable.name": command }, async (span) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", ...traceEnv() };
    if (name !== "build.astro") {
      delete env.OTEL_EXPORTER_OTLP_HEADERS;
      delete env.OTEL_EXPORTER_OTLP_TRACES_HEADERS;
    }
    const child = spawn(command, args, {
      stdio: "inherit",
      env,
    });
    const code = await new Promise<number>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => {
        if (signal) span.setAttribute("process.exit.signal", signal);
        resolve(code ?? (signal ? 128 + constants.signals[signal] : 1));
      });
    });
    span.setAttribute("process.exit.code", code);
    if (code !== 0) {
      process.exitCode = code;
      throw new Error(name);
    }
  });
}

try {
  await withTracing(() =>
    traceOperation("build", {}, async (span) => {
      if (span.isRecording()) {
        console.log(`Build trace: ${span.spanContext().traceId}`);
        await run("build.astro", "node", ["scripts/build-astro.ts"]);
      } else {
        await run("build.astro", "astro", ["build"]);
      }
      await run("build.test", "node", [
        "--test",
        "scripts/origin.test.ts",
        "scripts/tracing.test.ts",
      ]);
      await traceOperation("build.contract", {}, async () => {
        await import("./site-contract.ts");
        if (process.exitCode) throw new Error("Site contract failed");
      });
    }),
  );
} catch (error) {
  if (!process.exitCode) {
    console.error(error);
    process.exitCode = 1;
  }
}
