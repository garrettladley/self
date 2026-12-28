import assert from "node:assert/strict";
import test from "node:test";
import { resolveSiteOrigin } from "../src/site/origin.ts";

test("local builds use the preview origin unless explicitly configured", () => {
  assert.equal(resolveSiteOrigin({}), "http://localhost:4321");
  assert.equal(resolveSiteOrigin({ SITE_URL: "http://localhost:4329/" }), "http://localhost:4329");
});

test("Vercel previews prefer the branch host over deployment and production URLs", () => {
  const env = {
    VERCEL_ENV: "preview",
    VERCEL_URL: "deploy.example",
    SITE_URL: "https://prod.example",
  };
  assert.equal(resolveSiteOrigin(env), "https://deploy.example");
  assert.equal(
    resolveSiteOrigin({ ...env, VERCEL_BRANCH_URL: "branch.example" }),
    "https://branch.example",
  );
});

test("production builds keep the public origin", () => {
  const env = { VERCEL_ENV: "production" };
  assert.equal(resolveSiteOrigin(env), "https://garrettladley.com");
  assert.equal(
    resolveSiteOrigin({ ...env, VERCEL_PROJECT_PRODUCTION_URL: "prod.example" }),
    "https://prod.example",
  );
});
