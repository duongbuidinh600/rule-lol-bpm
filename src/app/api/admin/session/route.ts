import {
  attachRefreshedAuthCookies,
  clearAdminAuthCookies,
  readAdminTokensFromRequest,
  resolveAdminSession,
  setAdminAuthCookies,
} from "@/lib/auth/session";
import {
  DEFAULT_MAX_MUTATION_BYTES,
  noStoreJson,
  validateMutationRequest,
  validateSameOrigin,
} from "@/lib/http/guards";
import { AuthError } from "@/lib/ports/errors";
import { getAdminAuth } from "@/lib/runtime/services";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const resolved = await resolveAdminSession(req);
    if (resolved.status === "authenticated") {
      const response = noStoreJson({
        authenticated: true,
        admin: {
          userId: resolved.session.userId,
          email: resolved.session.email,
        },
      });
      attachRefreshedAuthCookies(response, resolved.refreshedTokens, req);
      return response;
    }

    const response = noStoreJson({
      authenticated: false,
      admin: null,
    });
    if (resolved.status === "forbidden" || resolved.hadCookies) {
      clearAdminAuthCookies(response, req);
    }
    return response;
  } catch {
    return noStoreJson(
      { authenticated: false, admin: null },
      { status: 200 },
    );
  }
}

export async function POST(req: Request) {
  const validated = await validateMutationRequest(
    req,
    DEFAULT_MAX_MUTATION_BYTES,
  );
  if (!validated.ok) {
    return validated.response;
  }

  const rawEmail = validated.body.email;
  const rawPassword = validated.body.password;
  const email = typeof rawEmail === "string" ? rawEmail.trim() : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";

  if (
    !email ||
    email.length > 320 ||
    !email.includes("@") ||
    /\s/.test(email) ||
    !password ||
    password.length > 1024
  ) {
    return noStoreJson(
      { error: "Nhập email và mật khẩu quản trị." },
      { status: 400 },
    );
  }

  try {
    const { session, tokens } = await getAdminAuth().signIn(email, password);
    const response = noStoreJson(
      {
        authenticated: true,
        admin: {
          userId: session.userId,
          email: session.email,
        },
      },
      { status: 200 },
    );
    setAdminAuthCookies(response, tokens, req);
    return response;
  } catch (error) {
    if (error instanceof AuthError) {
      return noStoreJson({ error: error.message }, { status: error.status });
    }
    return noStoreJson(
      { error: "Không thể đăng nhập quản trị lúc này. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const originError = validateSameOrigin(req);
  if (originError) {
    return originError;
  }

  const { accessToken } = readAdminTokensFromRequest(req);
  try {
    await getAdminAuth().signOut(accessToken ?? undefined);
  } catch {
    // Clearing cookies always completes sign-out cleanly even if token is already expired.
  }

  const response = noStoreJson(
    { authenticated: false, admin: null },
    { status: 200 },
  );
  clearAdminAuthCookies(response, req);
  return response;
}
