import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  computeReferenceSplit,
  DEFAULT_BLUE_SLOTS,
  isValidBlueSlotPreset,
  rankMembers,
} from "@/lib/domain/team-split";
import { todayInVietnam } from "@/lib/domain/time";
import type {
  Member,
  ReferenceSplit,
  SessionStanding,
} from "@/lib/domain/types";
import {
  describeIncompleteAttendees,
  isCompleteAttendeeList,
  resolveAttendees,
} from "@/lib/mcp/attendees";
import { PROFILE_TERMS, RANK_TERMS, SLOT_TERM } from "@/lib/mcp/glossary";
import {
  IDENTIFIER_HELP,
  identifierListSchema,
  recentMatchesSchema,
} from "@/lib/mcp/inputs";
import { hideArchivedInLineup } from "@/lib/mcp/archived";
import { loadProfileData, profilesFor } from "@/lib/mcp/profile-data";
import { DETAILED_CHAMPIONS } from "@/lib/mcp/profile-view";
import { answerFromStore, errorResult, jsonResult } from "@/lib/mcp/results";

const BLUE_SLOTS_MESSAGE =
  "blueSlots must be exactly [1,3,5,8,10] (the current rule) or [1,4,6,7,10] (the old rule); omit it for the current rule";

const inputSchema = z.object({
  // Any count up to 20 is accepted, so a wrong count gets candidates, not a schema error.
  players: identifierListSchema(
    "players must list the 10 Members who are playing",
    0,
  ).describe(`Exactly 10 Members who are playing. ${IDENTIFIER_HELP}`),
  blueSlots: z
    .array(z.number().int())
    .refine(isValidBlueSlotPreset, BLUE_SLOTS_MESSAGE)
    .optional()
    .describe(
      "Slots that go to Blue in the Reference Split: [1,3,5,8,10] (default) or [1,4,6,7,10] (old rule, only if the user asks for it).",
    ),
  recentMatches: recentMatchesSchema,
});

function splitTenMembers(
  members: Member[],
  standings: SessionStanding[],
  blueSlots: readonly number[],
): ReferenceSplit {
  const chosen = new Set(members.map((member) => member.id));
  const ranked = rankMembers(standings, members).filter((row) =>
    chosen.has(row.id),
  );
  return computeReferenceSplit(ranked, blueSlots);
}

function buildGuidance(split: ReferenceSplit) {
  const unranked = split.order.filter((slot) => slot.rank === null);
  return {
    primaryBasis: "memberProfiles",
    referenceOnly: "referenceSplit",
    steps: [
      "Do your own balance analysis from memberProfiles: standing, preferred and played roles, champion pool, win rate, recent grades, recent Matches and the latest Session Review.",
      "Give each team a sensible Top, Jungle, Mid, ADC and Support, and spread strong and weak form evenly.",
      "Use only this data. Never look up or use Riot solo-queue ranks.",
      "Treat referenceSplit as a baseline: it follows rank order only and ignores roles and form. Say where your proposal differs from it and why.",
      "Answer in the user's language with two teams, Đội Xanh (Blue) and Đội Đỏ (Red), keeping names exactly as written.",
      "Your proposal is not saved. An Admin confirms the Daily Lineup on the website; todayLineup, when present, is already confirmed, so mention it.",
    ],
    ...(unranked.length
      ? {
          unrankedAttendees: unranked.map((slot) => slot.name),
          unrankedNote:
            "These attendees have neither an Official Rank nor an Estimated Rank, so they are placed last in the Slot order. Judge their strength with the user.",
        }
      : {}),
  };
}

export function registerPrepareTeamSplit(server: McpServer): void {
  server.registerTool(
    "prepare_team_split",
    {
      title: "Prepare Team Split",
      description:
        "Call this to make two balanced 5v5 teams from the 10 Members playing today. One call returns: memberProfiles for all ten (the primary basis for your own analysis); " +
        "referenceSplit, a fixed baseline where Slots 1,3,5,8,10 form Blue (Đội Xanh) and 2,4,6,7,9 form Red (Đội Đỏ), with a Markdown table ready to copy; " +
        "todayLineup, the split an Admin already confirmed for today, or null; and guidance on how to answer. " +
        `${SLOT_TERM} ${RANK_TERMS} ${PROFILE_TERMS} ` +
        `Here championStats holds only the ${DETAILED_CHAMPIONS} most played champions and otherChampions names the rest. ` +
        "If the list is not exactly 10 distinct, clearly identified Members, the call fails and returns the candidates to choose from.",
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ players, blueSlots, recentMatches }) =>
      answerFromStore(async (store) => {
        const roster = await store.getRoster();
        const resolved = resolveAttendees(players, roster.members);
        if (!isCompleteAttendeeList(players, resolved)) {
          return errorResult(
            describeIncompleteAttendees(players, resolved, roster.members),
          );
        }

        const [data, todayLineup] = await Promise.all([
          loadProfileData(store),
          store.getDailyLineup(todayInVietnam()),
        ]);
        const split = splitTenMembers(
          resolved.members,
          data.standings,
          blueSlots ?? DEFAULT_BLUE_SLOTS,
        );
        const bySlot = split.order.map((slot) =>
          resolved.members.find((member) => member.id === slot.id)!,
        );
        const { blue, red, order, clipboard } = split;

        return jsonResult({
          memberProfiles: profilesFor(
            bySlot,
            data,
            roster.members,
            recentMatches,
            DETAILED_CHAMPIONS,
          ),
          referenceSplit: {
            blue,
            red,
            order,
            blueSlots: split.blueSlots,
            redSlots: split.redSlots,
            markdownTable: clipboard.text,
          },
          todayLineup: hideArchivedInLineup(todayLineup, roster.members),
          guidance: buildGuidance(split),
        });
      }),
  );
}
