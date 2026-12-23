import { loadSession } from "@/components/analysis/load-session";
import { currentReview } from "@/components/analysis/session-view";
import { markdown } from "@/lib/domain/analysis";
import { storeErrorResponse } from "@/lib/http/admin-mutation";

/** Builds the Markdown report of a whole Session from the live records. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;
  try {
    const session = await loadSession(date);
    if (!session) {
      return new Response("Chưa có trận đấu nào cho ngày này.", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    const { matches, roster, review } = session;
    return new Response(
      markdown(matches, roster, currentReview(matches, review)),
      {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="phan-tich-${date}.md"`,
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (error) {
    return storeErrorResponse(error);
  }
}
