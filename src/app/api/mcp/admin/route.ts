import { createMcpHandler } from "mcp-handler";
import { ADMIN_INSTRUCTIONS } from "@/lib/mcp/admin/instructions";
import {
  registerPreviewMatch,
  registerRecordMatch,
  registerRemoveMatch,
} from "@/lib/mcp/admin/match-tools";
import { registerCloseSession, registerGetSessionStatus } from "@/lib/mcp/admin/session-tools";
import { withAdminToken } from "@/lib/mcp/admin/token";
import { withRequestLimits } from "@/lib/mcp/request-limits";
import { registerListMembers } from "@/lib/mcp/tools/list-members";

/**
 * The MCP server that records Matches (ADR 0004). Unlike /api/mcp it needs a token, and
 * it sends no CORS headers, so web pages cannot call it.
 */
const handler = createMcpHandler(
  (server) => {
    registerGetSessionStatus(server);
    registerPreviewMatch(server);
    registerRecordMatch(server);
    registerRemoveMatch(server);
    registerCloseSession(server);
    registerListMembers(server);
  },
  {
    serverInfo: { name: "bpm-lol-admin-mcp", version: "1.0.0" },
    instructions: ADMIN_INSTRUCTIONS,
    maxSubscriptions: 0,
  },
);

/**
 * Waits for the whole answer. The handler streams it, and Next refreshes only the pages
 * that were named before the response is returned.
 */
async function answerWhole(request: Request): Promise<Response> {
  const response = await handler(request);
  const { status, statusText, headers } = response;
  const body = response.body ? await response.arrayBuffer() : null;
  return new Response(body, { status, statusText, headers });
}

const protectedHandler = withAdminToken(withRequestLimits(answerWhole));

export { protectedHandler as GET, protectedHandler as POST };
