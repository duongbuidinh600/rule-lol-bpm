import { revalidatePath } from "next/cache";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import { answerFromStore, errorResult, type ToolResult } from "@/lib/mcp/results";
import { StoreConflictError } from "@/lib/ports/errors";
import type { Store } from "@/lib/ports/store";

const CONFLICT_MESSAGE =
  "Someone else changed the Match history at the same moment. Nothing was written. Call get_session_status and preview again.";

/** Runs a recording tool, and tells the agent why the rules refuse its request. */
export function answerRecording(
  answer: (store: Store) => Promise<ToolResult>,
): Promise<ToolResult> {
  return answerFromStore(async (store) => {
    try {
      return await answer(store);
    } catch (error) {
      if (error instanceof RecordingRefusal) return errorResult({ error: error.message });
      if (error instanceof StoreConflictError) return errorResult({ error: CONFLICT_MESSAGE });
      throw error;
    }
  });
}

/** Shows the new data on the site. The write already succeeded, so a failure is only logged. */
export function refreshPages(): void {
  try {
    revalidatePath("/", "layout");
  } catch (error) {
    console.error("Could not refresh the pages:", error);
  }
}
