import type { Roster } from "@/lib/domain/types";

export class StoreConflictError extends Error {
  readonly status = 409 as const;
  readonly roster?: Roster;
  readonly revision?: number;

  constructor(
    message: string,
    options?: { roster?: Roster; revision?: number },
  ) {
    super(message);
    this.name = "StoreConflictError";
    this.roster = options?.roster;
    this.revision = options?.revision;
  }
}

export class StoreValidationError extends Error {
  readonly status = 400 as const;

  constructor(message: string) {
    super(message);
    this.name = "StoreValidationError";
  }
}

export class AuthError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

/** The sign-in service did not answer. Nothing is known about the session. */
export class AuthUnavailableError extends Error {
  readonly status = 503 as const;

  constructor() {
    super("Chưa kiểm tra được đăng nhập lúc này. Vui lòng thử lại sau.");
    this.name = "AuthUnavailableError";
  }
}

export class TooManyAttemptsError extends Error {
  readonly status = 429 as const;

  constructor() {
    super("Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau vài phút.");
    this.name = "TooManyAttemptsError";
  }
}
