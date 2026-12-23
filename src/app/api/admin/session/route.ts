import {
  attachRefreshedAuthCookies,
  clearAdminAuthCookies,
  endAdminSession,
  resolveAdminSession,
  setAdminAuthCookies,
  signInAdmin,
} from "@/lib/auth/session";
import {
  DEFAULT_MAX_MUTATION_BYTES,
  noStoreJson,
  validateMutationRequest,
  validateSameOrigin,
} from "@/lib/http/guards";
import {
  AuthError,
  AuthUnavailableError,
  TooManyAttemptsError,
} from "@/lib/ports/errors";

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
  } catch (error) {
    // The cookies stay: nothing was found out about them.
    console.error("Could not check the Admin session:", error);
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
    const { session, tokens } = await signInAdmin(req, email, password);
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
    if (
      error instanceof AuthError ||
      error instanceof AuthUnavailableError ||
      error instanceof TooManyAttemptsError
    ) {
      return noStoreJson({ error: error.message }, { status: error.status });
    }
    console.error("Admin sign-in failed:", error);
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

  try {
    await endAdminSession(req);
  } catch (error) {
    // The cookies go anyway: the Admin asked to be signed out of this browser.
    console.error("Could not end the Admin session at Supabase:", error);
  }

  const response = noStoreJson(
    { authenticated: false, admin: null },
    { status: 200 },
  );
  clearAdminAuthCookies(response, req);
  return response;
}
