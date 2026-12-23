import type { Roster } from "@/lib/domain/types";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";

export interface PostgrestLikeError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

export function isPostgrestConflict(error: PostgrestLikeError): boolean {
  return (
    error.details === "CONFLICT" ||
    Boolean(error.message?.startsWith("CONFLICT:"))
  );
}

export function isPostgrestValidation(error: PostgrestLikeError): boolean {
  return (
    error.details === "VALIDATION" ||
    Boolean(error.message?.startsWith("VALIDATION:")) ||
    error.code === "23514" ||
    error.code === "22P02"
  );
}

export function mapPostgrestError(
  error: PostgrestLikeError,
  options?: { roster?: Roster; revision?: number },
): Error {
  const rawMessage = (error.message ?? "Database error").trim();
  if (isPostgrestConflict(error)) {
    const clean = rawMessage.replace(/^CONFLICT:\s*/, "");
    return new StoreConflictError(clean, options);
  }
  if (isPostgrestValidation(error)) {
    const clean = rawMessage.replace(/^VALIDATION:\s*/, "");
    return new StoreValidationError(clean);
  }
  return new Error(rawMessage);
}
