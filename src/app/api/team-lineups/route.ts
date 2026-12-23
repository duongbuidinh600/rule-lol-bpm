import { revalidatePath } from "next/cache";
import { isValidIsoDate, todayInVietnam } from "@/lib/domain/time";
import { validateDailyLineupInput } from "@/lib/domain/validators";
import {
  handleAdminMutation,
  storeErrorResponse,
} from "@/lib/http/admin-mutation";
import { noStoreJson } from "@/lib/http/guards";
import { StoreConflictError } from "@/lib/ports/errors";
import type { UpsertDailyLineupInput } from "@/lib/ports/store";
import { getStore } from "@/lib/runtime/services";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const today = todayInVietnam();
  const date = new URL(req.url).searchParams.get("date") ?? today;
  if (!isValidIsoDate(date)) {
    return noStoreJson(
      { error: "Ngày thi đấu chưa hợp lệ." },
      { status: 400 },
    );
  }
  try {
    const lineup = await getStore().getDailyLineup(date);
    return noStoreJson({ today, date, lineup });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

/** A stale revision answers with the lineup confirmed in the meantime. */
async function publish(input: UpsertDailyLineupInput, adminUserId: string) {
  const store = getStore();
  const today = input.date;
  try {
    const lineup = await store.upsertDailyLineup(input, adminUserId, today);
    revalidatePath("/chia-team");
    return noStoreJson({ today, date: today, lineup });
  } catch (error) {
    if (!(error instanceof StoreConflictError)) throw error;
    const lineup = await store.getDailyLineup(today);
    return noStoreJson(
      { error: error.message, today, date: today, lineup },
      { status: error.status },
    );
  }
}

export async function PUT(req: Request) {
  return handleAdminMutation(req, async (body, admin) => {
    const input = validateDailyLineupInput(
      body,
      await getStore().getRoster(),
      todayInVietnam(),
    );
    if (!input.ok) {
      return noStoreJson({ error: input.error }, { status: 400 });
    }
    return publish(input.data, admin.userId);
  });
}
