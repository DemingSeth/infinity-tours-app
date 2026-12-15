import "server-only";

import { headers } from "next/headers";
import packageJson from "@/package.json";
import { describeBrowser, environmentName } from "./shared";

// Help and Requests: the parts of a request worked out on the server rather
// than trusted from the page.

export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function serverContext(): Promise<Record<string, string>> {
  const h = await headers();
  return {
    app_version: packageJson.version,
    code_version: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7),
    environment: environmentName(process.env.VERCEL_ENV),
    browser: describeBrowser(h.get("user-agent")),
  };
}
