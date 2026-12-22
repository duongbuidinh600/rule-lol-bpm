import type { FundEntry } from "@/lib/domain/types";
import {
  handleAdminMutation,
  storeErrorResponse,
} from "@/lib/http/admin-mutation";
import { noStoreJson } from "@/lib/http/guards";
import type { AppendFundEntryInput } from "@/lib/ports/store";
import { getStore } from "@/lib/runtime/services";

export const dynamic = "force-dynamic";

/** Lists what guests may see, so audit columns such as `createdBy` stay private. */
function toPublicEntry(entry: FundEntry) {
  const { revision, kind, amount, delta, balance, reason, updatedAt } = entry;
  return { revision, kind, amount, delta, balance, reason, updatedAt };
}

export async function GET(req: Request) {
  const includeHistory =
    new URL(req.url).searchParams.get("history") === "1";
  try {
    const { entries, ...fund } = await getStore().getTeamFund({
      includeHistory,
    });
    return noStoreJson(
      includeHistory
        ? { ...fund, entries: (entries ?? []).map(toPublicEntry) }
        : fund,
    );
  } catch (error) {
    return storeErrorResponse(error);
  }
}

export async function PUT(req: Request) {
  return handleAdminMutation(req, async (body, admin) => {
    // The Store validates every field and checks the revision.
    const input = body as unknown as AppendFundEntryInput;
    return noStoreJson(await getStore().appendFundEntry(input, admin.userId));
  });
}
