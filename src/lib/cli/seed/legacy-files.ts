import { readFile } from "node:fs/promises";
import vm from "node:vm";
import type { Match, SessionReview } from "@/lib/domain/types";

/** Runs a script of the old site and returns the globals that it set. */
function runLegacyScript(
  source: string,
  filename: string,
): Record<string, unknown> {
  const sandbox: Record<string, unknown> = {};
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename });
  return sandbox;
}

export async function loadLegacyReviewsFile(
  filePath: string,
): Promise<Record<string, SessionReview>> {
  const raw = await readFile(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    return JSON.parse(raw) as Record<string, SessionReview>;
  }
  const sandbox = runLegacyScript(raw, filePath);
  const reviewsByDate = sandbox.BPMReviews as
    Record<string, SessionReview> | undefined;
  if (reviewsByDate && typeof reviewsByDate === "object") {
    return reviewsByDate;
  }
  const single = sandbox.BPMCommentary as SessionReview | undefined;
  if (single?.date) {
    return { [single.date]: single };
  }
  throw new Error(`Unable to extract Session Reviews from ${filePath}.`);
}

export async function loadLegacyHistoryFile(
  filePath: string,
): Promise<Match[]> {
  const raw = await readFile(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    return JSON.parse(raw) as Match[];
  }
  const sandbox = runLegacyScript(raw, filePath);
  const matches = (sandbox.BPM_HISTORY ?? sandbox.BPMHistory) as
    Match[] | undefined;
  if (Array.isArray(matches)) {
    return matches;
  }
  throw new Error(`Unable to extract legacy Match history from ${filePath}.`);
}
