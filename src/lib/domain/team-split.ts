import type {
  AttendeeAmbiguousItem,
  AttendeeCandidate,
  AttendeeDuplicateItem,
  AttendeeMatchItem,
  AttendeeMatchResult,
  AttendeeUnmatchedItem,
  LineupClipboardTable,
  Member,
  RankedMember,
  ReferenceSplit,
  ReferenceSplitRow,
  ReferenceSplitSlot,
  SessionStanding,
} from "./types";
import { findActiveMember } from "./member-identity";
import { normalizeKey } from "./validators";

export const BLUE_SLOTS_DEC25 = [1, 3, 6, 8, 10] as const;
export const DEFAULT_BLUE_SLOTS = BLUE_SLOTS_DEC25;
export const PREVIOUS_BLUE_SLOTS = [1, 3, 5, 8, 10] as const;
export const LEGACY_BLUE_SLOTS = [1, 4, 6, 7, 10] as const;

const ALL_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function normalizeAttendeeInput(value: string): string {
  return normalizeKey(value.trim().replace(/^#/, ""));
}

function foldForSuggestion(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[ch] ?? ch;
  });
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function remainingSlots(blueSlots: readonly number[]): number[] {
  return ALL_SLOTS.filter((slot) => !blueSlots.includes(slot));
}

export function isValidBlueSlotPreset(blueSlots: readonly number[]): boolean {
  if (blueSlots.length !== 5) return false;
  if (!blueSlots.every((n) => Number.isSafeInteger(n))) return false;
  return [DEFAULT_BLUE_SLOTS, PREVIOUS_BLUE_SLOTS, LEGACY_BLUE_SLOTS].some(
    preset => preset.every((value, i) => blueSlots[i] === value),
  );
}

type MemberStanding = Pick<
  RankedMember,
  "rank" | "estimated" | "score" | "games"
>;

function toRankedMember(
  member: Member,
  standing: MemberStanding,
): RankedMember {
  return {
    id: member.id,
    memberId: member.id,
    name: member.name,
    tag: member.tag,
    ...standing,
  };
}

/** The Members of the standings, each one once, with their Official Rank. */
function officiallyRanked(
  standings: SessionStanding[],
  activeMembers: Member[],
): RankedMember[] {
  const rows = new Map<string, RankedMember>();
  for (const entry of standings) {
    const member = findActiveMember(entry, activeMembers);
    if (!member || rows.has(member.id)) continue;
    rows.set(
      member.id,
      toRankedMember(member, {
        rank: entry.rank,
        estimated: false,
        score: entry.attendance?.finalScore ?? entry.score,
        games: entry.games ?? 0,
      }),
    );
  }
  return [...rows.values()];
}

function byEstimate(member: Member, includeEstimates: boolean): RankedMember {
  const hasEstimate =
    includeEstimates &&
    typeof member.estimatedRank === "number" &&
    Number.isSafeInteger(member.estimatedRank) &&
    member.estimatedRank > 0;
  const rank = hasEstimate ? member.estimatedRank! : null;
  return toRankedMember(member, {
    rank,
    estimated: rank !== null,
    score: null,
    games: 0,
  });
}

/**
 * Combines latest finalized Leaderboard standings with active Members,
 * ordering by Official Rank ascending -> Estimated Rank ascending (Vietnamese tie-break)
 * -> unranked (Vietnamese alphabetical). Official Rank always precedes Estimated Rank on ties.
 */
export function rankMembers(
  standings: SessionStanding[],
  members: Member[],
  { includeEstimates = true }: { includeEstimates?: boolean } = {},
): RankedMember[] {
  const activeMembers = members.filter((m) => !m.archived);
  const official = officiallyRanked(standings, activeMembers);
  const confirmed = new Set(official.map((row) => row.id));
  const others = activeMembers
    .filter((member) => !confirmed.has(member.id))
    .map((member) => byEstimate(member, includeEstimates));

  return [...official, ...others].sort(
    (left, right) =>
      (left.rank ?? Infinity) - (right.rank ?? Infinity) ||
      Number(left.estimated) - Number(right.estimated) ||
      (left.estimated || left.rank === null
        ? left.name.localeCompare(right.name, "vi")
        : 0),
  );
}

export function buildLineupClipboardTable(
  rows: Array<{ blue: string; red: string }>,
): LineupClipboardTable {
  const htmlRows = rows
    .map(
      ({ blue, red }) =>
        `<tr><td><strong>${escapeHtml(blue)}</strong></td><td><strong>${escapeHtml(red)}</strong></td></tr>`,
    )
    .join("");
  const html = `<table class="team-result-table"><thead><tr><th scope="col" class="team-result-blue">Đội Xanh</th><th scope="col" class="team-result-red">Đội Đỏ</th></tr></thead><tbody>${htmlRows}</tbody></table>`;

  const escapeCell = (name: string) =>
    name.replace(/[\\|]/g, "\\$&").replace(/[\r\n]+/g, " ");
  const pairNames = rows.map(({ blue, red }) => [
    escapeCell(blue),
    escapeCell(red),
  ]);
  const header = ["Đội Xanh", "Đội Đỏ"];
  const widths = header.map((label, idx) =>
    Math.max(label.length, ...pairNames.map((row) => row[idx].length)),
  );
  const divider = widths.map((w) => "-".repeat(w));
  const text = [header, divider, ...pairNames]
    .map(
      (row) =>
        `| ${row.map((cell, idx) => cell.padEnd(widths[idx])).join(" | ")} |`,
    )
    .join("\n");

  return { html, text };
}

export function computeReferenceSplit(
  rankedTen: RankedMember[],
  blueSlots: readonly number[] = DEFAULT_BLUE_SLOTS,
): ReferenceSplit {
  if (rankedTen.length !== 10) {
    throw new Error("Cần đúng 10 thành viên để chia đội.");
  }
  if (!isValidBlueSlotPreset(blueSlots)) {
    throw new Error("Suất chia đội không hợp lệ.");
  }
  return assembleSplit(rankedTen, blueSlots);
}

/** Both preset and score-based splits share the same display and copy format. */
export function assembleSplit(rankedTen: RankedMember[], blueSlots: readonly number[]): ReferenceSplit {
  const redSlots = remainingSlots(blueSlots);
  const order: ReferenceSplitSlot[] = rankedTen.map((member, index) => ({
    id: member.id,
    name: member.name,
    slot: index + 1,
    rank: member.rank,
    estimated: member.estimated,
  }));

  const blue = blueSlots.map((slot) => order[slot - 1]);
  const red = redSlots.map((slot) => order[slot - 1]);
  const rows: ReferenceSplitRow[] = blue.map((blueSlot, idx) => ({
    blue: blueSlot,
    red: red[idx],
  }));
  const clipboard = buildLineupClipboardTable(
    rows.map((row) => ({ blue: row.blue.name, red: row.red.name })),
  );

  return {
    blue,
    red,
    order,
    rows,
    blueSlots: [...blueSlots],
    redSlots,
    clipboard,
  };
}

function toCandidate(member: Member): AttendeeCandidate {
  return {
    id: member.id,
    name: member.name,
    tag: member.tag,
    accounts: [...member.accounts],
  };
}

function memberMatchesExact(member: Member, normalizedKey: string): boolean {
  if (!normalizedKey) return false;
  const identifiers: string[] = [
    member.id,
    member.name,
    member.sourceName,
    ...member.accounts,
  ];
  if (member.tag) {
    identifiers.push(member.tag);
  }
  return identifiers.some(
    (candidate) => normalizeKey(candidate) === normalizedKey,
  );
}

/** How well a name of a Member fits what was typed: lower is closer. */
function tokenScore(query: string, token: string): number {
  if (token === query) return 0;
  const lengthPenalty = Math.abs(token.length - query.length) * 0.01;
  if (token.startsWith(query) || query.startsWith(token)) {
    return 1 + lengthPenalty;
  }
  if (token.includes(query) || query.includes(token)) return 2 + lengthPenalty;
  const distance = levenshtein(query, token);
  const maxLength = Math.max(query.length, token.length);
  return distance <= 2 || distance / maxLength <= 0.35
    ? 3 + distance
    : Infinity;
}

function memberScore(query: string, member: Member): number {
  const tokens = [
    member.name,
    member.sourceName,
    member.tag,
    ...member.accounts,
    ...member.accounts.map((acc) => acc.split("#")[0] ?? ""),
  ]
    .filter(Boolean)
    .map(foldForSuggestion)
    .filter(Boolean);
  return Math.min(Infinity, ...tokens.map((token) => tokenScore(query, token)));
}

function suggestCandidates(
  rawInput: string,
  activeMembers: Member[],
): AttendeeCandidate[] {
  const query = foldForSuggestion(rawInput.replace(/^#/, ""));
  if (!query) return [];

  const scored = activeMembers
    .map((member) => ({ member, score: memberScore(query, member) }))
    .filter(({ score }) => score < Infinity);

  return scored
    .sort(
      (a, b) =>
        a.score - b.score || a.member.name.localeCompare(b.member.name, "vi"),
    )
    .slice(0, 5)
    .map((entry) => toCandidate(entry.member));
}

/** The Members that two or more of the inputs name. */
function findDuplicates(matched: AttendeeMatchItem[]): AttendeeDuplicateItem[] {
  const byMember = new Map<string, AttendeeDuplicateItem>();
  for (const { input, member } of matched) {
    const inputs = byMember.get(member.id)?.inputs ?? [];
    byMember.set(member.id, {
      memberId: member.id,
      memberName: member.name,
      inputs: [...inputs, input],
    });
  }
  return [...byMember.values()].filter((item) => item.inputs.length > 1);
}

/**
 * Matches attendee identifiers against active Members using exact Unicode NFC +
 * trim + optional leading `#` strip + case-insensitive comparison.
 * Never guesses on unrecognized or ambiguous identifiers.
 */
export function matchAttendeeInputs(
  inputs: string[],
  members: Member[],
): AttendeeMatchResult {
  const activeMembers = members.filter((m) => !m.archived);
  const matched: AttendeeMatchItem[] = [];
  const unmatched: AttendeeUnmatchedItem[] = [];
  const ambiguous: AttendeeAmbiguousItem[] = [];

  for (const input of inputs) {
    const key = normalizeAttendeeInput(input);
    const hits = key
      ? activeMembers.filter((member) => memberMatchesExact(member, key))
      : [];

    if (hits.length === 1) {
      matched.push({ input, member: hits[0] });
    } else if (hits.length > 1) {
      ambiguous.push({ input, candidates: hits.map(toCandidate) });
    } else {
      unmatched.push({
        input,
        suggestions: suggestCandidates(input, activeMembers),
      });
    }
  }

  return { matched, unmatched, ambiguous, duplicates: findDuplicates(matched) };
}
