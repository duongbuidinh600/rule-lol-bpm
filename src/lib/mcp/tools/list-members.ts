import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { answerFromStore, jsonResult } from "@/lib/mcp/results";

export function registerListMembers(server: McpServer): void {
  server.registerTool(
    "list_members",
    {
      title: "List Members",
      description:
        "List everyone currently in the BPM LoL group with their id, name, tag (short group nickname), accounts (Riot IDs) and preferred roles, plus the date of the latest Session with final results. " +
        "Use it to find out who exists or how to spell a name. Call get_member_details for performance data.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      answerFromStore(async (store) => {
        const [roster, latest] = await Promise.all([
          store.getRoster(),
          store.getLatestStandings(),
        ]);
        return jsonResult({
          latestSessionDate: latest?.date ?? null,
          members: roster.members
            .filter((member) => !member.archived)
            .map(({ id, name, tag, accounts, roles }) => ({
              id,
              name,
              tag,
              accounts,
              roles,
            })),
        });
      }),
  );
}
