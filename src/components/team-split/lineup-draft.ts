import { computeBalancedSplit, isThursday } from "@/lib/domain/score-split";
import {
  computeReferenceSplit,
  DEFAULT_BLUE_SLOTS,
  LEGACY_BLUE_SLOTS,
  remainingSlots,
} from "@/lib/domain/team-split";
import type {
  DailyLineup,
  LineupMode,
  RankedMember,
  ReferenceSplitSlot,
} from "@/lib/domain/types";

export const TEAM_PICK_SIZE = 10;

/** The confirmed lineup of one date, as an Admin has seen it. 0 means none. */
export interface LineupVersion {
  date: string;
  revision: number;
}

/** An Admin's unconfirmed Team Proposal. */
export interface LineupDraft {
  open: boolean;
  step: "pick" | "arrange";
  selectedIds: string[];
  /** Blue side after swaps. Null means the Slot split. */
  blueIds: string[] | null;
  seen: LineupVersion;
}

export interface TeamSplit {
  balance?: DailyLineup["balance"];
  mode: LineupMode;
  blueSlots: number[] | null;
  /** Both teams are in rank order. */
  blue: ReferenceSplitSlot[];
  red: ReferenceSplitSlot[];
}

function slotSplit(ranked: RankedMember[], selectedIds: string[]) {
  const picked = ranked.filter((member) => selectedIds.includes(member.id));
  return picked.length === TEAM_PICK_SIZE
    ? computeReferenceSplit(picked)
    : null;
}

export function splitTeams(
  ranked: RankedMember[],
  { selectedIds, blueIds, seen }: LineupDraft,
  tuesdayIds?: string[],
): TeamSplit | null {
  if (isThursday(seen.date)) {
    const picked = ranked.filter((m) => selectedIds.includes(m.id));
    const split = computeBalancedSplit(picked, tuesdayIds);
    if (!split) return null;
    const { blue, red, balance } = split;
    return { mode: "custom", blueSlots: null, blue, red, balance };
  }
  const split = slotSplit(ranked, selectedIds);
  if (!split) return null;
  if (!blueIds) {
    const { blue, red } = split;
    return { mode: "slots", blueSlots: [...DEFAULT_BLUE_SLOTS], blue, red };
  }
  return {
    mode: "custom",
    blueSlots: null,
    blue: split.order.filter((player) => blueIds.includes(player.id)),
    red: split.order.filter((player) => !blueIds.includes(player.id)),
  };
}

/** Exchanges two Members on opposite teams. */
export function swapMembers(
  ranked: RankedMember[],
  draft: LineupDraft,
  firstId: string,
  secondId: string,
): LineupDraft {
  if (isThursday(draft.seen.date)) return draft;
  const teams = splitTeams(ranked, draft);
  const split = slotSplit(ranked, draft.selectedIds);
  if (!teams || !split) return draft;

  const blue = teams.blue.map((player) => player.id);
  if (blue.includes(firstId) === blue.includes(secondId)) return draft;
  const next = blue.map((id) => {
    if (id === firstId) return secondId;
    return id === secondId ? firstId : id;
  });
  const isSlotSplit = split.blue.every((player) => next.includes(player.id));
  return { ...draft, blueIds: isSlotSplit ? null : next };
}

export function toggleMember(draft: LineupDraft, id: string): LineupDraft {
  const picked = draft.selectedIds.includes(id);
  if (!picked && draft.selectedIds.length >= TEAM_PICK_SIZE) return draft;
  const selectedIds = picked
    ? draft.selectedIds.filter((other) => other !== id)
    : [...draft.selectedIds, id];
  return { ...draft, selectedIds, blueIds: null };
}

/** The body of `PUT /api/team-lineups`, or null without ten Members. */
export function confirmationRequest(
  ranked: RankedMember[],
  draft: LineupDraft,
  tuesdayIds?: string[],
) {
  const teams = splitTeams(ranked, draft, tuesdayIds);
  if (!teams) return null;
  return {
    date: draft.seen.date,
    revision: draft.seen.revision,
    ...(teams.balance && { scores: teams.balance.players.map((p) => p.score) }),
    mode: teams.mode,
    blueSlots: teams.blueSlots,
    blue: teams.blue.map((player) => player.id),
    red: teams.red.map((player) => player.id),
  };
}

/** Why the Admin must look again before confirming, if at all. */
export function staleReason(
  seen: LineupVersion,
  current: LineupVersion,
): "new-day" | "new-lineup" | null {
  if (seen.date !== current.date) return "new-day";
  return seen.revision === current.revision ? null : "new-lineup";
}

/** Archived Members leave the draft, and any swaps made with them. */
export function keepActiveMembers(
  draft: LineupDraft,
  activeIds: ReadonlySet<string>,
): LineupDraft {
  const selectedIds = draft.selectedIds.filter((id) => activeIds.has(id));
  if (selectedIds.length === draft.selectedIds.length) return draft;
  return { ...draft, selectedIds, blueIds: null, step: "pick" };
}

export function startDraft(
  lineup: DailyLineup | null,
  today: string,
  activeIds: ReadonlySet<string>,
): LineupDraft {
  return keepActiveMembers(
    {
      open: true,
      step: "pick",
      selectedIds: lineup?.memberIds ?? [],
      blueIds:
        lineup?.mode === "custom" && !isThursday(today)
          ? lineup.memberIds.slice(0, 5)
          : null,
      seen: { date: today, revision: lineup?.revision ?? 0 },
    },
    activeIds,
  );
}

export function serializeDraft(draft: LineupDraft): string {
  return JSON.stringify(draft);
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string");
}

function isDraft(value: unknown): value is LineupDraft {
  const draft = value as Partial<LineupDraft> | null;
  return (
    typeof draft?.open === "boolean" &&
    (draft.step === "pick" || draft.step === "arrange") &&
    isIdList(draft.selectedIds) &&
    (draft.blueIds === null || isIdList(draft.blueIds)) &&
    typeof draft.seen?.date === "string" &&
    Number.isSafeInteger(draft.seen.revision)
  );
}

export function restoreDraft(
  saved: string | null,
  activeIds: ReadonlySet<string>,
): LineupDraft | null {
  if (!saved) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(saved);
  } catch {
    return null;
  }
  return isDraft(parsed) ? keepActiveMembers(parsed, activeIds) : null;
}

export interface OrderedPlayer {
  slot: number;
  id: string;
  name: string;
  team: "blue" | "red";
}

/** The ten Members in Slot order. A custom split has no Slot numbers. */
export function publishedOrder(lineup: DailyLineup): OrderedPlayer[] | null {
  if (lineup.mode !== "slots") return null;
  const blueSlots = lineup.blueSlots ?? [...LEGACY_BLUE_SLOTS];
  const redSlots = remainingSlots(blueSlots);
  const blue = lineup.blue.map((name, index) => ({
    slot: blueSlots[index],
    id: lineup.memberIds[index],
    name,
    team: "blue" as const,
  }));
  const red = lineup.red.map((name, index) => ({
    slot: redSlots[index],
    id: lineup.memberIds[lineup.blue.length + index],
    name,
    team: "red" as const,
  }));
  return [...blue, ...red].sort((left, right) => left.slot - right.slot);
}
