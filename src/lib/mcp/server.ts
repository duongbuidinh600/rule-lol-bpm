import type { McpServer } from "@modelcontextprotocol/server";
import { registerGetDailyLineup } from "@/lib/mcp/tools/get-daily-lineup";
import { registerGetMemberDetails } from "@/lib/mcp/tools/get-member-details";
import { registerListMembers } from "@/lib/mcp/tools/list-members";
import { registerPrepareTeamSplit } from "@/lib/mcp/tools/prepare-team-split";

export function registerBpmTools(server: McpServer): void {
  registerListMembers(server);
  registerGetMemberDetails(server);
  registerGetDailyLineup(server);
  registerPrepareTeamSplit(server);
}
