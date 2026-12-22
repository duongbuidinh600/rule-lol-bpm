import { revalidatePath } from "next/cache";
import { noStoreJson } from "@/lib/http/guards";

/**
 * Refreshes the cached pages after data changed outside the site, such as a history
 * import. It needs CRON_SECRET and, unlike /api/health, refuses when none is set.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return noStoreJson({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  revalidatePath("/", "layout");
  return noStoreJson({ ok: true });
}
