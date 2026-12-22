import type { Store } from "@/lib/ports/store";
import { getStore } from "@/lib/runtime/services";

const STORE_FAILURE_MESSAGE =
  "The BPM LoL data is unavailable right now, so this call has no result. Tell the user and try again later. Do not invent data.";

export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
}

export function jsonResult(payload: unknown): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(payload) }] };
}

/** A refused request. The payload tells the agent how to repair the call. */
export function errorResult(payload: unknown): ToolResult {
  return { ...jsonResult(payload), isError: true };
}

/**
 * Runs a tool against the Store. A failure may carry raw Postgres text, so it is
 * logged and the agent gets a general message instead.
 */
export async function answerFromStore(
  answer: (store: Store) => Promise<ToolResult>,
): Promise<ToolResult> {
  try {
    return await answer(getStore());
  } catch (error) {
    console.error("MCP tool failed:", error);
    return errorResult({ error: STORE_FAILURE_MESSAGE });
  }
}
