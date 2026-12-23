import { z } from "zod";
import { riotIdSchema, replayParticipantSchema } from "@/lib/domain/replay";
import { isValidIsoDate } from "@/lib/domain/time";

const riotId = z.string().trim().min(3).max(60);

export const matchInputShape = {
  matchId: z
    .string()
    .regex(/^[A-Z]{2,5}\d*-\d{1,20}$/)
    .describe("Match ID: the replay's file name without .rofl, such as VN2-1679990803."),
  date: z
    .string()
    .refine(isValidIsoDate, "Use a real date as YYYY-MM-DD")
    .describe("The day it was played in Vietnam, YYYY-MM-DD. Not in the replay: ask the user."),
  gameVersion: z
    .string()
    .regex(/^\d+(\.\d+){1,3}$/)
    .describe("Game version from the replay header, such as 16.24.846.9498."),
  gameLength: z
    .int()
    .min(60_000)
    .max(3 * 60 * 60_000)
    .describe("gameLength of the replay, in milliseconds, unrounded."),
  participants: z
    .array(replayParticipantSchema)
    .length(10)
    .describe(
      "The ten participants of statsJson with these fields, copied unchanged. Correct TEAM_POSITION only when the user confirms that the client labelled a position wrongly.",
    ),
  accountHolders: z
    .array(
      z
        .object({
          riotId: riotId.describe("The Riot ID in the replay."),
          memberId: z
            .string()
            .min(1)
            .max(80)
            .optional()
            .describe("id from list_members of the Member who really played."),
          participant: z
            .union([riotIdSchema, z.string().regex(/^[^#]{1,80}$/)])
            .optional()
            .describe(
              "Instead of memberId, for someone who is not a Member: their name on the Leaderboard, or their own Riot ID, which then also goes into newParticipants.",
            ),
        })
        .refine((h) => (h.memberId === undefined) !== (h.participant === undefined), {
          message: "Give either memberId or participant",
        }),
    )
    .max(10)
    .optional()
    .describe("Only for Riot IDs that someone other than their owner played on. Confirm with the user."),
  newParticipants: z
    .array(riotId)
    .max(10)
    .optional()
    .describe("Riot IDs of people unknown to the group who play for the first time. Confirm with the user."),
};

export const previewCodeInput = z.string().regex(/^[0-9a-f]{16}$/);

export const initialScoresInput = z
  .array(
    z.object({
      participant: z.string().min(1).max(80),
      score: z.number().min(-100).max(100).multipleOf(0.01),
    }),
  )
  .max(10)
  .optional()
  .describe(
    "Starting scores that the group agreed for people new to the Leaderboard. Without one they start at 0.",
  );
