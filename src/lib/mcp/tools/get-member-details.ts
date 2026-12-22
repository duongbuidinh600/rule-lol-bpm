import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { resolveAttendees } from "@/lib/mcp/attendees";
import { PROFILE_TERMS, RANK_TERMS } from "@/lib/mcp/glossary";
import {
  IDENTIFIER_HELP,
  identifierListSchema,
  recentMatchesSchema,
} from "@/lib/mcp/inputs";
import { loadProfileData, profilesFor } from "@/lib/mcp/profile-data";
import { answerFromStore, jsonResult } from "@/lib/mcp/results";

const inputSchema = z.object({
  players: identifierListSchema(
    "players must list 1 to 20 Member identifiers",
    1,
  ).describe(`1 to 20 Members. ${IDENTIFIER_HELP}`),
  recentMatches: recentMatchesSchema,
});

export function registerGetMemberDetails(server: McpServer): void {
  server.registerTool(
    "get_member_details",
    {
      title: "Get Member Profiles",
      description:
        "Get the Member Profile of specific Members: preferred roles, Leaderboard standing, win rate, recent performance grades, averages per role and per champion, latest Matches, and the latest written Session Review (Vietnamese). " +
        `${RANK_TERMS} ${PROFILE_TERMS} ` +
        "Entries that cannot be resolved are returned under unmatched (with suggestions) or ambiguous (with every candidate): ask the user which person is meant, then call again with that id. " +
        "For splitting ten people into teams use prepare_team_split instead.",
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ players, recentMatches }) =>
      answerFromStore(async (store) => {
        const roster = await store.getRoster();
        const { members, unmatched, ambiguous } = resolveAttendees(
          players,
          roster.members,
        );

        return jsonResult({
          memberProfiles: profilesFor(
            members,
            await loadProfileData(store),
            roster.members,
            recentMatches,
          ),
          unmatched,
          ambiguous,
        });
      }),
  );
}
