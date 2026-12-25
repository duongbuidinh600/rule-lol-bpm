import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { isValidIsoDate, todayInVietnam } from "@/lib/domain/time";
import { hideArchivedInLineup } from "@/lib/mcp/archived";
import { SLOT_TERM } from "@/lib/mcp/glossary";
import { answerFromStore, jsonResult } from "@/lib/mcp/results";

const inputSchema = z.object({
  date: z
    .string()
    .refine(
      isValidIsoDate,
      "date must be a real calendar date written YYYY-MM-DD, for example 2026-12-17; omit it for today",
    )
    .optional()
    .describe("Session date as YYYY-MM-DD. Omit for today in Vietnam time."),
});

export function registerGetDailyLineup(server: McpServer): void {
  server.registerTool(
    "get_daily_lineup",
    {
      title: "Get Daily Lineup",
      description:
        "Get the Daily Lineup: the one 5v5 split an Admin confirmed for a date. " +
        "Returns today (the current date in Vietnam), the date asked for, and lineup, which is null when nothing was confirmed for that date. " +
        "blue and red hold Member names; memberIds lists the Blue five followed by the Red five. " +
        'mode "slots" means the split follows the Slot rule, with blueSlots naming the Slots that went to Blue (Đội Xanh, the other five go to Red, Đội Đỏ); mode "custom" has no preset. With balance it is an automatic Thursday split with scores in memberIds order. Without balance it is a manual split. ' +
        SLOT_TERM,
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ date }) =>
      answerFromStore(async (store) => {
        const today = todayInVietnam();
        const target = date ?? today;
        const [lineup, roster] = await Promise.all([
          store.getDailyLineup(target),
          store.getRoster(),
        ]);
        return jsonResult({
          today,
          date: target,
          lineup: hideArchivedInLineup(lineup, roster.members),
        });
      }),
  );
}
