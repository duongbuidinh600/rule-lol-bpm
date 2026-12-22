import type { Roster } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

const OFFLINE_MESSAGE = "Không thể kết nối máy chủ. Vui lòng thử lại.";
const SAVE_FAILED_MESSAGE = "Chưa lưu được thay đổi.";

export type SaveMemberResult =
  | { ok: true; roster: Roster }
  /** `roster` comes with a `409` and is the latest stored one. `status` 0 means offline. */
  | { ok: false; status: number; error: string; roster?: Roster };

/** The stored roster, or `null` when it cannot be read. */
export async function fetchRoster(): Promise<Roster | null> {
  try {
    const response = await fetch("/api/players", { cache: "no-store" });
    return response.ok ? ((await response.json()) as Roster) : null;
  } catch {
    return null;
  }
}

export async function saveMember(
  input: UpdateMemberProfileInput,
): Promise<SaveMemberResult> {
  let response: Response;
  try {
    response = await fetch("/api/players", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(input),
    });
  } catch {
    return { ok: false, status: 0, error: OFFLINE_MESSAGE };
  }

  const body = (await response.json().catch(() => null)) as
    | (Roster & { error?: string; roster?: Roster })
    | null;
  if (response.ok && body) return { ok: true, roster: body };
  return {
    ok: false,
    status: response.status,
    error: body?.error ?? SAVE_FAILED_MESSAGE,
    roster: body?.roster,
  };
}
