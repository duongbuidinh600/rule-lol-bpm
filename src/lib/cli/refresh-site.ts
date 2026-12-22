/** The cached pages are refreshed by the site itself, see src/app/api/revalidate. */

const TIMEOUT_MS = 15_000;

export interface RefreshSiteOptions {
  siteUrl?: string;
  cronSecret?: string;
  fetch?: typeof globalThis.fetch;
}

export type RefreshSiteResult =
  | { status: "refreshed"; siteUrl: string }
  | { status: "skipped" }
  | { status: "failed"; warning: string };

function failed(reason: string): RefreshSiteResult {
  return {
    status: "failed",
    warning:
      `The data is saved, but the site's pages were not refreshed: ${reason}. ` +
      "The first visitor still gets the old page, which can be days old; " +
      "only the next visitor gets the new one.",
  };
}

/** Never throws: a page that stays old for one visit must not fail a finished import. */
export async function refreshSite(
  options: RefreshSiteOptions,
): Promise<RefreshSiteResult> {
  const siteUrl = options.siteUrl?.trim();
  const secret = options.cronSecret?.trim();
  if (!siteUrl || !secret) return { status: "skipped" };

  let endpoint: URL;
  try {
    endpoint = new URL("/api/revalidate", siteUrl);
  } catch {
    return failed(`SITE_URL "${siteUrl}" is not an address like https://name.vercel.app`);
  }

  try {
    const response = await (options.fetch ?? fetch)(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      return failed(`${endpoint.href} answered HTTP ${response.status}`);
    }
    return { status: "refreshed", siteUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return failed(`could not reach ${endpoint.href} (${message})`);
  }
}

/** For the CLIs, after a write: reads SITE_URL and CRON_SECRET and prints the outcome. */
export async function refreshSiteFromEnv(prefix: string): Promise<void> {
  const result = await refreshSite({
    siteUrl: process.env.SITE_URL,
    cronSecret: process.env.CRON_SECRET,
  });
  if (result.status === "refreshed") {
    console.log(`${prefix} Refreshed the pages of ${result.siteUrl}`);
  } else if (result.status === "skipped") {
    console.log(`${prefix} No SITE_URL and CRON_SECRET: no site was asked to refresh its pages.`);
  } else {
    console.warn(`${prefix} Warning: ${result.warning}`);
  }
}
