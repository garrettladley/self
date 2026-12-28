const LOCAL_SITE_URL = "http://localhost:4321";
const PRODUCTION_SITE_URL = "https://garrettladley.com";

export function resolveSiteOrigin(env: Record<string, string | undefined>): string {
  const previewHost = env.VERCEL_BRANCH_URL || env.VERCEL_URL;
  if (env.VERCEL_ENV === "preview" && previewHost) {
    return new URL(`https://${previewHost}`).origin;
  }
  if (env.SITE_URL) return new URL(env.SITE_URL).origin;
  if (!env.VERCEL_ENV || env.VERCEL_ENV === "development") return LOCAL_SITE_URL;

  return env.VERCEL_PROJECT_PRODUCTION_URL
    ? new URL(`https://${env.VERCEL_PROJECT_PRODUCTION_URL}`).origin
    : PRODUCTION_SITE_URL;
}
