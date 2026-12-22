import type { FundEntryKind, TeamFundState } from "@/lib/domain/types";

export type SaveFundOutcome =
  | { status: "saved"; fund: TeamFundState }
  /** Another write came first. */
  | { status: "conflict"; error: string }
  /** The Admin session is gone. */
  | { status: "signed-out"; error: string }
  | { status: "failed"; error: string };

const NO_ANSWER =
  "Không nhận được phản hồi. Bạn có thể bấm Lưu lại: nếu khoản này đã được ghi, hệ thống sẽ báo quỹ vừa thay đổi chứ không ghi trùng.";
const SESSION_EXPIRED = "Phiên quản trị đã hết hạn. Hãy đăng nhập lại.";

export async function saveFundEntry(input: {
  kind: FundEntryKind;
  amount: number;
  reason: string;
  revision: number;
}): Promise<SaveFundOutcome> {
  try {
    const response = await fetch("/api/team-fund", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify(input),
    });
    if (response.status === 401) {
      return { status: "signed-out", error: SESSION_EXPIRED };
    }
    const data = (await response.json()) as TeamFundState & { error?: string };
    if (response.ok) return { status: "saved", fund: data };

    const error = data.error || "Không thể lưu khoản thu chi.";
    if (response.status === 409) return { status: "conflict", error };
    if (response.status === 403) return { status: "signed-out", error };
    return { status: "failed", error };
  } catch {
    return { status: "failed", error: NO_ANSWER };
  }
}
