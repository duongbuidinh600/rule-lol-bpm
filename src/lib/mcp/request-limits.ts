/*
 * The server is public and every tool call reads the database, so one request must not
 * be able to ask for many of them.
 */

const MAX_BODY_BYTES = 64 * 1024;

type Handler = (request: Request) => Promise<Response>;

function refusal(status: number, message: string): Response {
  return Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32600, message } },
    { status },
  );
}

/** The whole body, or null as soon as it passes the limit. */
async function readCapped(request: Request): Promise<Blob | null> {
  const chunks: BlobPart[] = [];
  let size = 0;
  const reader = request.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(chunks);
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

/** A JSON-RPC batch. Anything that is not JSON is left for the handler to answer. */
function isBatch(text: string): boolean {
  return text.trimStart().startsWith("[");
}

export function withRequestLimits(handler: Handler): Handler {
  return async (request) => {
    if (!request.body) return handler(request);
    const body = await readCapped(request);
    if (!body) return refusal(413, "The request is larger than 64 KB.");
    if (isBatch(await body.text())) {
      return refusal(400, "Batches are not supported: send one message per request.");
    }
    return handler(
      new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body,
      }),
    );
  };
}
