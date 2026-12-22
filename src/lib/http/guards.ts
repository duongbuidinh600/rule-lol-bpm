import { NextResponse } from "next/server";

export const DEFAULT_MAX_MUTATION_BYTES = 8192;

export type MutationValidationResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse };

export function noStoreJson(body: unknown, init?: ResponseInit): NextResponse {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  return NextResponse.json(body, {
    ...init,
    headers,
  });
}

/** The protocol that the first proxy saw, lowercased. */
export function forwardedProtocol(req: Request): string | undefined {
  return req.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
}

function getExpectedOrigin(req: Request): string | null {
  try {
    const requestUrl = new URL(req.url);
    const forwardedProto = forwardedProtocol(req);
    const protocol =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : requestUrl.protocol.replace(/:$/, "");

    const host =
      req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      req.headers.get("host")?.trim() ||
      requestUrl.host;

    if (!host) return null;
    const expected = new URL(`${protocol}://${host}`);
    return expected.origin;
  } catch {
    return null;
  }
}

export function validateSameOrigin(req: Request): NextResponse | null {
  const originHeader = req.headers.get("origin")?.trim();
  if (!originHeader) {
    return noStoreJson({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return noStoreJson({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  const expectedOrigin = getExpectedOrigin(req);
  if (
    !expectedOrigin ||
    parsedOrigin.origin === "null" ||
    parsedOrigin.origin !== expectedOrigin
  ) {
    return noStoreJson({ error: "Yêu cầu không hợp lệ." }, { status: 403 });
  }

  return null;
}

function refuseMutation(
  error: string,
  status: number,
): MutationValidationResult {
  return { ok: false, response: noStoreJson({ error }, { status }) };
}

const INVALID_SIZE_MESSAGE = "Kích thước dữ liệu chưa hợp lệ.";
const INVALID_BODY_MESSAGE = "Dữ liệu gửi lên chưa hợp lệ.";

/** The JSON object of the body, or `null` when the body holds anything else. */
function parseJsonObject(rawBytes: Uint8Array): Record<string, unknown> | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function validateMutationRequest(
  req: Request,
  maxBytes = DEFAULT_MAX_MUTATION_BYTES,
): Promise<MutationValidationResult> {
  const originError = validateSameOrigin(req);
  if (originError) {
    return { ok: false, response: originError };
  }

  const contentType = req.headers.get("content-type") ?? "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (mediaType !== "application/json") {
    return refuseMutation("Dữ liệu gửi lên phải là JSON.", 415);
  }

  let rawBytes: Uint8Array;
  try {
    rawBytes = new Uint8Array(await req.arrayBuffer());
  } catch {
    return refuseMutation(INVALID_SIZE_MESSAGE, 400);
  }
  if (rawBytes.byteLength === 0 || rawBytes.byteLength > maxBytes) {
    return refuseMutation(INVALID_SIZE_MESSAGE, 400);
  }

  const body = parseJsonObject(rawBytes);
  return body ? { ok: true, body } : refuseMutation(INVALID_BODY_MESSAGE, 400);
}
