import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import { jsonResult } from "@/lib/mcp/results";
import { closeSession, loadHistory, previewClosing } from "@/lib/recording";
import { openingStandings, openSessionMatches } from "@/lib/recording/prepare-match";
import { initialScoresInput, previewCodeInput } from "./inputs";
import { answerRecording, refreshPages } from "./run";
import { leaderboardView } from "./views";

export function registerGetSessionStatus(server: McpServer): void {
  server.registerTool(
    "get_session_status",
    {
      title: "Get Session Status",
      description:
        "See where recording stands. With a Session open: its Matches, the Leaderboard that closing it now would give, and the previewCode that close_session needs. Otherwise: the current Leaderboard, which the next Session is scored with. Changes nothing.",
      inputSchema: z.object({ initialScores: initialScoresInput }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ initialScores }) =>
      answerRecording(async (store) => {
        const { matches } = await loadHistory(store);
        const open = openSessionMatches(matches);
        if (open.length === 0) {
          return jsonResult({
            openSession: null,
            lastClosedDate: matches.at(-1)?.date ?? null,
            leaderboard: leaderboardView([...openingStandings(matches).values()]),
          });
        }
        const openSession = { date: open[0].date, matchIds: open.map((match) => match.id) };
        try {
          const { previewCode, prepared } = await previewClosing(store, initialScores);
          return jsonResult({
            openSession,
            previewCode,
            leaderboardIfClosedNow: leaderboardView(prepared.standings),
          });
        } catch (error) {
          if (!(error instanceof RecordingRefusal)) throw error;
          return jsonResult({ openSession, cannotClose: error.message });
        }
      }),
  );
}

export function registerCloseSession(server: McpServer): void {
  server.registerTool(
    "close_session",
    {
      title: "Close Session",
      description:
        "Close the open Session and publish the new Leaderboard. Call it after the last Match of the day, once the user agrees with leaderboardIfClosedNow of get_session_status, and send its previewCode and the same initialScores. " +
        "This cannot be undone here: a closed Session takes no more Matches or corrections.",
      inputSchema: z.object({
        previewCode: previewCodeInput,
        initialScores: initialScoresInput,
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ previewCode, initialScores }) =>
      answerRecording(async (store) => {
        const closed = await closeSession(store, previewCode, initialScores);
        refreshPages();
        return jsonResult({
          closedSession: closed.date,
          matchIds: closed.matchIds,
          leaderboard: leaderboardView(closed.standings),
          next: "Tell the user that an Admin still has to run `npm run export-ledger` in the repository, which adds these Matches to the Markdown ledger.",
        });
      }),
  );
}
