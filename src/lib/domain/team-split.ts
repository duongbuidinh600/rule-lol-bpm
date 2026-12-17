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

export const DEFAULT_BLUE_SLOTS = [1, 3, 5, 8, 10] as const;
export const LEGACY_BLUE_SLOTS = [1, 4, 6, 7, 10] as const;

const ALL_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function normalizeIdentity(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase("vi");
}

function normalizeAttendeeInput(value: string): string {
  return value
    .normalize("NFC")
    .trim()
    .replace(/^#/, "")
    .trim()
    .toLocaleLowerCase("vi");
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

export function isValidBlueSlotPreset(
  blueSlots: readonly number[],
): boolean {
  if (blueSlots.length !== 5) return false;
  if (!blueSlots.every((n) => Number.isSafeInteger(n))) return false;
  const matchesDefault = DEFAULT_BLUE_SLOTS.every((v, i) => blueSlots[i] === v);
  const matchesLegacy = LEGACY_BLUE_SLOTS.every((v, i) => blueSlots[i] === v);
  return matchesDefault || matchesLegacy;
}

export function findActiveMemberForStanding(
  entry: Pick<SessionStanding, "id" | "name" | "playerId">,
  activeMembers: Member[],
): Member | undefined {
  if (entry.playerId) {
    const byPlayerId = activeMembers.find((m) => m.id === entry.playerId);
    if (byPlayerId) return byPlayerId;
  }
  const byId = activeMembers.find((m) => m.id === entry.id);
  if (byId) return byId;

  const findByValue = (raw: string): Member | undefined => {
    const key = normalizeIdentity(raw);
    if (!key) return undefined;
    const byAccount = activeMembers.find((m) =>
      m.accounts.some((account) => normalizeIdentity(account) === key),
    );
    if (byAccount || key.includes("#")) return byAccount;
    return activeMembers.find((m) =>
      [m.name, m.sourceName].some((val) => normalizeIdentity(val) === key),
    );
  };

  return findByValue(entry.name) ?? findByValue(entry.id);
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
  const confirmedMembers = new Set<string>();
  const rows: RankedMember[] = [];

  for (const entry of standings) {
    const member = findActiveMemberForStanding(entry, activeMembers);
    if (!member || confirmedMembers.has(member.id)) continue;
    confirmedMembers.add(member.id);
    rows.push({
      id: member.id,
      memberId: member.id,
      name: member.name,
      tag: member.tag,
      rank: entry.rank,
      estimated: false,
      score: entry.score,
      games: entry.games ?? 0,
    });
  }

  for (const member of activeMembers) {
    if (confirmedMembers.has(member.id)) continue;
    const hasEstimate =
      includeEstimates &&
      typeof member.estimatedRank === "number" &&
      Number.isSafeInteger(member.estimatedRank) &&
      member.estimatedRank > 0;
    const rank = hasEstimate ? member.estimatedRank! : null;
    rows.push({
      id: member.id,
      memberId: member.id,
      name: member.name,
      tag: member.tag,
      rank,
      estimated: rank !== null,
      score: null,
      games: 0,
    });
  }

  return rows.sort(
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
  return identifiers.some((candidate) => normalizeIdentity(candidate) === normalizedKey);
}

function suggestCandidates(
  rawInput: string,
  activeMembers: Member[],
): AttendeeCandidate[] {
  const query = foldForSuggestion(rawInput.replace(/^#/, ""));
  if (!query) return [];

  const scored: Array<{ member: Member; score: number }> = [];
  for (const member of activeMembers) {
    const tokens = [
      member.name,
      member.sourceName,
      member.tag,
      ...member.accounts,
      ...member.accounts.map((acc) => acc.split("#")[0] ?? ""),
    ]
      .filter(Boolean)
      .map(foldForSuggestion);

    let bestScore = Infinity;
    for (const token of tokens) {
      if (!token) continue;
      if (token === query) {
        bestScore = Math.min(bestScore, 0);
      } else if (token.startsWith(query) || query.startsWith(token)) {
        bestScore = Math.min(bestScore, 1 + Math.abs(token.length - query.length) * 0.01);
      } else if (token.includes(query) || query.includes(token)) {
        bestScore = Math.min(bestScore, 2 + Math.abs(token.length - query.length) * 0.01);
      } else {
        const dist = levenshtein(query, token);
        const maxLen = Math.max(query.length, token.length);
        if (dist <= 2 || dist / maxLen <= 0.35) {
          bestScore = Math.min(bestScore, 3 + dist);
        }
      }
    }
    if (bestScore < Infinity) {
      scored.push({ member, score: bestScore });
    }
  }

  return scored
    .sort(
      (a, b) =>
        a.score - b.score || a.member.name.localeCompare(b.member.name, "vi"),
    )
    .slice(0, 5)
    .map((entry) => toCandidate(entry.member));
}

/**
 * Matches attendee identifiers against active Members using exact Unicode NFC +
 * trim + optional leading `#` strip + Vietnamese casefold comparison.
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
  const seenInputsByMember = new Map<string, { name: string; inputs: string[] }>();

  for (const input of inputs) {
    const key = normalizeAttendeeInput(input);
    const hits = key
      ? activeMembers.filter((member) => memberMatchesExact(member, key))
      : [];

    if (hits.length === 1) {
      const member = hits[0];
      matched.push({ input, member });
      const existing = seenInputsByMember.get(member.id);
      if (existing) {
        existing.inputs.push(input);
      } else {
        seenInputsByMember.set(member.id, {
          name: member.name,
          inputs: [input],
        });
      }
    } else if (hits.length > 1) {
      ambiguous.push({
        input,
        candidates: hits.map(toCandidate),
      });
    } else {
      unmatched.push({
        input,
        suggestions: suggestCandidates(input, activeMembers),
      });
    }
  }

  const duplicates: AttendeeDuplicateItem[] = [];
  for (const [memberId, entry] of seenInputsByMember.entries()) {
    if (entry.inputs.length > 1) {
      duplicates.push({
        memberId,
        memberName: entry.name,
        inputs: entry.inputs,
      });
    }
  }

  return { matched, unmatched, ambiguous, duplicates };
}
