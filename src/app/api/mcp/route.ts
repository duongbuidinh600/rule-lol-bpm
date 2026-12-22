import { createMcpHandler } from "mcp-handler";
import { preflightResponse, withCors } from "@/lib/mcp/cors";
import { INSTRUCTIONS } from "@/lib/mcp/glossary";
import { registerBpmTools } from "@/lib/mcp/server";

/**
 * Public, read-only, stateless Streamable HTTP MCP server. No credentials, no
 * sessions, no Redis (see docs/adr/0002).
 */
const handler = createMcpHandler(registerBpmTools, {
  serverInfo: { name: "bpm-lol-mcp", version: "1.0.0" },
  instructions: INSTRUCTIONS,
});

const corsHandler = withCors(handler);

export { corsHandler as GET, corsHandler as POST };

export function OPTIONS(): Response {
  return preflightResponse();
}
