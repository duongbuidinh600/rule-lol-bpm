import type { NextResponse } from "next/server";
import {
  attachRefreshedAuthCookies,
  requireAdmin,
  type RequireAdminResult,
} from "@/lib/auth/session";
import { noStoreJson, validateMutationRequest } from "@/lib/http/guards";
import type { AdminSession } from "@/lib/ports/admin-auth";
import {
  AuthUnavailableError,
  StoreConflictError,
  StoreValidationError,
  TooManyAttemptsError,
} from "@/lib/ports/errors";

const UNEXPECTED_FAILURE_MESSAGE =
  "Hệ thống đang gặp sự cố. Vui lòng thử lại sau.";

/**
 * Turns a failed Store call into JSON. Only conflict and validation errors carry
 * text written for users. Anything else may hold raw Postgres details, so it is
 * logged and answered with a general message.
 */
export function storeErrorResponse(error: unknown): NextResponse {
  if (error instanceof StoreConflictError) {
    return noStoreJson(
      {
        error: error.message,
        ...(error.roster ? { roster: error.roster } : {}),
      },
      { status: error.status },
    );
  }
  if (
    error instanceof StoreValidationError ||
    error instanceof AuthUnavailableError ||
    error instanceof TooManyAttemptsError
  ) {
    return noStoreJson({ error: error.message }, { status: error.status });
  }
  console.error("Unexpected Store or session failure:", error);
  return noStoreJson({ error: UNEXPECTED_FAILURE_MESSAGE }, { status: 500 });
}

/**
 * Runs an Admin-only write behind the same-origin JSON checks and the Admin session.
 *
 * The session check may refresh the tokens, and Supabase then retires the old refresh
 * token. The new cookies therefore go out with every answer, rejected writes included.
 */
export async function handleAdminMutation(
  req: Request,
  write: (
    body: Record<string, unknown>,
    admin: AdminSession,
  ) => Promise<NextResponse>,
): Promise<NextResponse> {
  const validated = await validateMutationRequest(req);
  if (!validated.ok) return validated.response;

  let auth: RequireAdminResult;
  try {
    auth = await requireAdmin(req);
  } catch (error) {
    return storeErrorResponse(error);
  }
  if (!auth.ok) return auth.response;

  let response: NextResponse;
  try {
    response = await write(validated.body, auth.session);
  } catch (error) {
    response = storeErrorResponse(error);
  }
  return attachRefreshedAuthCookies(response, auth.refreshedTokens, req);
}
