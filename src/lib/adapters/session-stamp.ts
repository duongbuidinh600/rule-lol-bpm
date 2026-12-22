import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Supabase renews a session for as long as it is asked to, so the site keeps the sign-in
 * time itself. It travels in its own cookie as `<time>.<access mac>.<refresh mac>`, signed
 * together with both tokens: the visitor can neither change it, leave it out, nor move it
 * to other tokens.
 */

export type TokenKind = "access" | "refresh";

function signature(
  secret: string,
  signedInAt: number,
  kind: TokenKind,
  token: string,
): Buffer {
  return createHmac("sha256", secret)
    .update(`bpm-admin-session\0${kind}\0${signedInAt}\0${token}`)
    .digest();
}

export function sessionProof(
  secret: string,
  signedInAt: number,
  tokens: Record<TokenKind, string>,
): string {
  const macs = (["access", "refresh"] as const).map((kind) =>
    signature(secret, signedInAt, kind, tokens[kind]).toString("base64url"),
  );
  return [signedInAt, ...macs].join(".");
}

/** When the token's session was signed in, or null when the proof is not the site's. */
export function readSignInTime(
  secret: string,
  proof: string | undefined,
  kind: TokenKind,
  token: string,
): number | null {
  const parts = /^(\d+)\.([\w-]+)\.([\w-]+)$/.exec(proof ?? "");
  if (!parts) return null;
  const signedInAt = Number(parts[1]);
  const given = Buffer.from(parts[kind === "access" ? 2 : 3], "base64url");
  const expected = signature(secret, signedInAt, kind, token);
  return given.length === expected.length && timingSafeEqual(given, expected)
    ? signedInAt
    : null;
}
