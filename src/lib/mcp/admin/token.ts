import { createHash, timingSafeEqual } from "node:crypto";

type Handler = (request: Request) => Promise<Response>;

/** A shorter token could be guessed over the network. */
const MIN_TOKEN_LENGTH = 32;

const digest = (value: string) => createHash("sha256").update(value).digest();

function refusal(status: number, message: string, headers: HeadersInit = {}): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message } },
    { status, headers: { "Cache-Control": "no-store", ...headers } },
  );
}

/** Lets a request through only with `MCP_ADMIN_TOKEN`, and nobody while it is not set. */
export function withAdminToken(handler: Handler): Handler {
  return async (request) => {
    const token = process.env.MCP_ADMIN_TOKEN?.trim() ?? "";
    if (token.length < MIN_TOKEN_LENGTH) {
      console.error(`MCP_ADMIN_TOKEN is missing or shorter than ${MIN_TOKEN_LENGTH} characters`);
      return refusal(503, "The Admin MCP server is not set up.");
    }
    const given = /^Bearer +(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!given || !timingSafeEqual(digest(given), digest(token))) {
      return refusal(401, "A valid Admin token is required.", { "WWW-Authenticate": "Bearer" });
    }
    return handler(request);
  };
}
