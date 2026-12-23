import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { jsonResult } from "@/lib/mcp/results";
import { previewMatch, recordMatch, removeMatch } from "@/lib/recording";
import { matchInputShape, previewCodeInput } from "./inputs";
import { answerRecording, refreshPages } from "./run";
import { matchView } from "./views";

export function registerPreviewMatch(server: McpServer): void {
  server.registerTool(
    "preview_match",
    {
      title: "Preview Match Score",
      description:
        "Score one Match from its replay statistics by the group's rules, without saving anything. Returns the grade and points of all ten people, whether it would replace a Match already recorded in the open Session, and the previewCode that record_match needs. " +
        "Show the user the result before recording it.",
      inputSchema: z.object(matchInputShape),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) =>
      answerRecording(async (store) => {
        const { previewCode, prepared } = await previewMatch(store, input);
        return jsonResult({
          previewCode,
          replacesRecordedMatch: prepared.replaces,
          ...matchView(prepared.match),
        });
      }),
  );
}

export function registerRecordMatch(server: McpServer): void {
  server.registerTool(
    "record_match",
    {
      title: "Record Match",
      description:
        "Save a previewed Match to the open Session, once the user agrees with the preview. Send the same input as preview_match plus its previewCode. The Leaderboard does not change until close_session. " +
        "A Match of the open Session with the same Match ID is replaced, which is how wrong statistics or people are corrected. For a wrong Match ID, use remove_match.",
      inputSchema: z.object({ ...matchInputShape, previewCode: previewCodeInput }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ previewCode, ...input }) =>
      answerRecording(async (store) => {
        const { match, replaces } = await recordMatch(store, input, previewCode);
        refreshPages();
        return jsonResult({
          recorded: match.id,
          replacedRecordedMatch: replaces,
          next: "Record the next Match of this Session, or call get_session_status to close it.",
        });
      }),
  );
}

export function registerRemoveMatch(server: McpServer): void {
  server.registerTool(
    "remove_match",
    {
      title: "Remove Match",
      description:
        "Take a Match out of the open Session: one recorded by mistake, or whose Match ID or day was wrong. Only for Matches recorded with record_match, and only until close_session. Name the Match and ask the user before you call it.",
      inputSchema: z.object({ matchId: matchInputShape.matchId }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ matchId }) =>
      answerRecording(async (store) => {
        await removeMatch(store, matchId);
        refreshPages();
        return jsonResult({ removed: matchId });
      }),
  );
}
