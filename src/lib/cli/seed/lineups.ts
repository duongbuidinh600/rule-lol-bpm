import { readFile } from "node:fs/promises";
import type { SeedDailyLineupRecord } from "@/lib/adapters/supabase-mappers";
import { findActiveMember } from "@/lib/domain/member-identity";
import {
  isValidBlueSlotPreset,
  LEGACY_BLUE_SLOTS,
} from "@/lib/domain/team-split";
import { isValidIsoDate } from "@/lib/domain/time";
import type { LineupMode, Member, Roster } from "@/lib/domain/types";
import type { SkippedLineup } from "./types";

interface LegacyPublishedLineupFile {
  date: string;
  lineup: LegacyLineupPayload;
}

interface LegacyLineupPayload {
  blue?: string[];
  red?: string[];
  memberIds?: string[];
  mode?: LineupMode;
  blueSlots?: number[] | null;
  revision?: number;
  updatedAt?: string;
}

function resolveMemberIdByIdentifier(
  identifier: string,
  members: Member[],
): string {
  const value = identifier.trim();
  const found = findActiveMember({ id: value, name: value }, members);
  if (found) return found.id;
  throw new Error(
    `Unable to resolve active Member identifier "${identifier}" in lineup seed.`,
  );
}

function resolveTeams(
  matchDate: string,
  payload: LegacyLineupPayload,
  activeMembers: Member[],
): { blueMemberIds: string[]; redMemberIds: string[] } {
  const { memberIds, blue, red } = payload;
  if (Array.isArray(memberIds) && memberIds.length === 10) {
    const activeIds = new Set(activeMembers.map((m) => m.id));
    const unknown = memberIds.find((id) => !activeIds.has(id));
    if (unknown !== undefined) {
      throw new Error(
        `Lineup ${matchDate} references inactive or unknown Member ID "${unknown}".`,
      );
    }
    return {
      blueMemberIds: memberIds.slice(0, 5),
      redMemberIds: memberIds.slice(5, 10),
    };
  }
  if (
    Array.isArray(blue) &&
    Array.isArray(red) &&
    blue.length === 5 &&
    red.length === 5
  ) {
    const toId = (name: string) =>
      resolveMemberIdByIdentifier(name, activeMembers);
    return { blueMemberIds: blue.map(toId), redMemberIds: red.map(toId) };
  }
  throw new Error(
    `Lineup ${matchDate} must contain 5 blue and 5 red members or 10 memberIds.`,
  );
}

function blueSlotsOf(
  mode: LineupMode,
  blueSlots: number[] | null | undefined,
): number[] | null {
  if (mode !== "slots") return null;
  return Array.isArray(blueSlots) && isValidBlueSlotPreset(blueSlots)
    ? [...blueSlots]
    : [...LEGACY_BLUE_SLOTS];
}

export function parseLegacyLineupRecord(
  matchDate: string,
  payload: LegacyLineupPayload,
  roster: Roster,
): SeedDailyLineupRecord {
  if (!isValidIsoDate(matchDate)) {
    throw new Error(`Invalid lineup date "${matchDate}".`);
  }
  const { blueMemberIds, redMemberIds } = resolveTeams(
    matchDate,
    payload,
    roster.members.filter((m) => !m.archived),
  );
  if (new Set([...blueMemberIds, ...redMemberIds]).size !== 10) {
    throw new Error(
      `Lineup ${matchDate} must contain 10 distinct active Members.`,
    );
  }

  const mode: LineupMode = payload.mode === "custom" ? "custom" : "slots";
  const { revision } = payload;
  return {
    matchDate,
    blueMemberIds,
    redMemberIds,
    mode,
    blueSlots: blueSlotsOf(mode, payload.blueSlots),
    revision:
      typeof revision === "number" &&
      Number.isSafeInteger(revision) &&
      revision >= 1
        ? revision
        : 1,
    ...(payload.updatedAt ? { updatedAt: payload.updatedAt } : {}),
  };
}

/** The published legacy lineup, the only one that must parse. */
export async function loadPublishedLineup(
  filePath: string | null,
  roster: Roster,
): Promise<SeedDailyLineupRecord[]> {
  if (!filePath) return [];
  const published = JSON.parse(
    await readFile(filePath, "utf8"),
  ) as LegacyPublishedLineupFile;
  if (!published?.date || !published?.lineup) return [];
  return [parseLegacyLineupRecord(published.date, published.lineup, roster)];
}

/**
 * The optional `.local/lineups.json`. It is a live local file, so an old entry may name a
 * Member who has since been archived or renamed. That must not block the rest.
 */
export async function loadLocalLineups(
  filePath: string | null,
  roster: Roster,
): Promise<{
  lineups: SeedDailyLineupRecord[];
  skippedLineups: SkippedLineup[];
}> {
  if (!filePath) return { lineups: [], skippedLineups: [] };
  const local = JSON.parse(await readFile(filePath, "utf8")) as Record<
    string,
    LegacyLineupPayload
  >;
  const lineups: SeedDailyLineupRecord[] = [];
  const skippedLineups: SkippedLineup[] = [];
  for (const [date, payload] of Object.entries(local)) {
    try {
      lineups.push(parseLegacyLineupRecord(date, payload, roster));
    } catch (error) {
      skippedLineups.push({
        date,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { lineups, skippedLineups };
}
