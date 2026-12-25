import {
  computeBalancedSplit,
  isThursday,
  precedingTuesday,
} from "@/lib/domain/score-split";
import { rankMembers } from "@/lib/domain/team-split";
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

async function splitContext(date: string) {
  if (!isThursday(date)) return {};
  const tuesday = await getStore().getDailyLineup(precedingTuesday(date));
  return { tuesdayIds: tuesday?.memberIds ?? [] };
}

export async function GET(req: Request) {
  const today = todayInVietnam();
  const date = new URL(req.url).searchParams.get("date") ?? today;
  if (!isValidIsoDate(date)) {
    return noStoreJson({ error: "Ngày thi đấu chưa hợp lệ." }, { status: 400 });
  }
  try {
    const [lineup, context] = await Promise.all([
      getStore().getDailyLineup(date),
      splitContext(date),
    ]);
    return noStoreJson({ today, date, lineup, ...context });
  } catch (error) {
    return storeErrorResponse(error);
  }
}

/** A stale revision answers with the lineup confirmed in the meantime. */
async function publish(
  input: UpsertDailyLineupInput,
  adminUserId: string,
  context: { tuesdayIds?: string[] },
) {
  const store = getStore();
  const today = input.date;
  try {
    const lineup = await store.upsertDailyLineup(input, adminUserId, today);
    revalidatePath("/chia-team");
    return noStoreJson({ today, date: today, lineup, ...context });
  } catch (error) {
    if (!(error instanceof StoreConflictError)) throw error;
    const lineup = await store.getDailyLineup(today);
    return noStoreJson(
      { error: error.message, today, date: today, lineup, ...context },
      { status: error.status },
    );
  }
}

export async function PUT(req: Request) {
  return handleAdminMutation(req, async (body, admin) => {
    const store = getStore();
    const roster = await store.getRoster();
    const today = todayInVietnam();
    const input = validateDailyLineupInput(body, roster, today);
    if (!input.ok) {
      return noStoreJson({ error: input.error }, { status: 400 });
    }
    if (!isThursday(today)) return publish(input.data, admin.userId, {});

    // The browser nominates attendees. Only the server can assign their sides.
    const [latest, context] = await Promise.all([
      store.getLatestStandings(today),
      splitContext(today),
    ]);
    const { blue, red, mode } = input.data;
    const ids = new Set([...blue, ...red]);
    const picked = rankMembers(latest?.standings ?? [], roster.members).filter(
      (member) => ids.has(member.id),
    );
    const split = computeBalancedSplit(picked, context.tuesdayIds);
    if (!split) {
      return noStoreJson(
        { error: "Thứ 5 cần đủ 10 người có điểm BXH chính thức." },
        { status: 400 },
      );
    }
    const scores = body.scores;
    if (
      mode !== "custom" ||
      split.blue.some((m, i) => blue[i] !== m.id) ||
      split.red.some((m, i) => red[i] !== m.id) ||
      !Array.isArray(scores) ||
      scores.length !== 10 ||
      split.balance.players.some((p, i) => scores[i] !== p.score)
    ) {
      return noStoreJson(
        {
          error:
            "Đội hình hoặc điểm chưa khớp với kết quả chia tự động. Hãy kiểm tra lại trước khi chốt.",
        },
        { status: 400 },
      );
    }
    return publish(
      { ...input.data, balance: split.balance },
      admin.userId,
      context,
    );
  });
}
