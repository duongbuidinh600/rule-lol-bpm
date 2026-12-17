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

function getExpectedOrigin(req: Request): string | null {
  try {
    const requestUrl = new URL(req.url);
    const forwardedProto = req.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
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
    return {
      ok: false,
      response: noStoreJson(
        { error: "Dữ liệu gửi lên phải là JSON." },
        { status: 415 },
      ),
    };
  }

  let rawBytes: Uint8Array;
  try {
    rawBytes = new Uint8Array(await req.arrayBuffer());
  } catch {
    return {
      ok: false,
      response: noStoreJson(
        { error: "Kích thước dữ liệu chưa hợp lệ." },
        { status: 400 },
      ),
    };
  }

  if (rawBytes.byteLength === 0 || rawBytes.byteLength > maxBytes) {
    return {
      ok: false,
      response: noStoreJson(
        { error: "Kích thước dữ liệu chưa hợp lệ." },
        { status: 400 },
      ),
    };
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(rawBytes);
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      response: noStoreJson(
        { error: "Dữ liệu gửi lên chưa hợp lệ." },
        { status: 400 },
      ),
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      response: noStoreJson(
        { error: "Dữ liệu gửi lên chưa hợp lệ." },
        { status: 400 },
      ),
    };
  }

  return { ok: true, body: parsed as Record<string, unknown> };
}
