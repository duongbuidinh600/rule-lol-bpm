import { NextResponse } from "next/server";
import { getStore } from "@/lib/runtime/services";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader !== null && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const timestamp = new Date().toISOString();
  try {
    const result = await getStore().checkHealth();
    return NextResponse.json(
      { ok: result.ok, latencyMs: result.latencyMs, timestamp },
      {
        status: result.ok ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      { ok: false, timestamp },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
