import { BLUE_SLOTS_DEC25 } from "@/lib/domain/team-split";
import { withAttendance } from "@/lib/domain/scoring/attendance";
import type {
  DailyLineup,
  FundEntry,
  FundEntryKind,
  Match,
  MatchPlayer,
  Member,
  MemberRole,
  Roster,
  SessionReview,
  SessionStanding,
  TeamFundState,
  TeamSide,
} from "@/lib/domain/types";
import type {
  DailyLineupRow,
  FundEntryRow,
  MatchPlayerRow,
  MatchRow,
  PlayerAccountRow,
  PlayerRow,
  RosterMetaRow,
  SessionReviewRow,
  SessionStandingRow,
  UnassignedAccountRow,
} from "./rows";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toNullableUuid(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export function hydrateRoster(
  meta: RosterMetaRow | null,
  playerRows: PlayerRow[],
  accountRows: PlayerAccountRow[],
  unassignedRows: UnassignedAccountRow[],
): Roster {
  const accountsByPlayer = new Map<string, PlayerAccountRow[]>();
  for (const row of accountRows) {
    const list = accountsByPlayer.get(row.player_id) ?? [];
    list.push(row);
    accountsByPlayer.set(row.player_id, list);
  }

  const orderedPlayers = [...playerRows].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "vi"),
  );

  const members: Member[] = orderedPlayers.map((row) => {
    const accounts = (accountsByPlayer.get(row.id) ?? [])
      .sort((a, b) => a.position - b.position)
      .map((a) => a.riot_id);
    const hasEstimatedRank =
      row.estimated_rank !== null && row.estimated_rank !== undefined;
    return {
      id: row.id,
      name: row.name,
      sourceName: row.source_name,
      tag: row.tag ?? "",
      accounts,
      roles: (row.roles ?? []) as MemberRole[],
      archived: Boolean(row.archived),
      ...(hasEstimatedRank
        ? { estimatedRank: Number(row.estimated_rank) }
        : {}),
    };
  });

  return {
    revision: meta ? Number(meta.revision) : 0,
    members,
    unassigned: unassignedRows.map((row) => row.riot_id),
  };
}

export function hydrateDailyLineup(
  row: DailyLineupRow,
  memberNamesById: Map<string, string>,
): DailyLineup {
  const blueIds = row.blue_member_ids ?? [];
  const redIds = row.red_member_ids ?? [];
  return {
    date: row.match_date,
    ...(row.balance && { balance: row.balance }),
    blue: blueIds.map((id) => memberNamesById.get(id) ?? id),
    red: redIds.map((id) => memberNamesById.get(id) ?? id),
    memberIds: [...blueIds, ...redIds],
    mode: row.mode === "custom" ? "custom" : "slots",
    // Keep the implicit preset tied to its original version even if the default changes.
    blueSlots: row.blue_slots?.map(Number) ?? (
      row.mode === "slots" && row.match_date >= "2026-12-25" ? [...BLUE_SLOTS_DEC25] : null
    ),
    revision: Number(row.revision),
    updatedAt: row.updated_at,
  };
}

export function hydrateTeamFund(
  entryRows: FundEntryRow[],
  includeHistory: boolean,
): TeamFundState {
  const sorted = [...entryRows].sort(
    (a, b) => Number(b.revision) - Number(a.revision),
  );
  const latest = sorted[0];
  const base: TeamFundState = latest
    ? {
        balance: Number(latest.balance_after),
        revision: Number(latest.revision),
        updatedAt: latest.created_at,
      }
    : {
        balance: null,
        revision: 0,
        updatedAt: null,
      };

  if (!includeHistory) {
    return base;
  }

  const entries: FundEntry[] = sorted.map((row) => ({
    id: String(row.id),
    revision: Number(row.revision),
    kind: row.kind as FundEntryKind,
    amount: Number(row.amount),
    delta: Number(row.delta),
    balance: Number(row.balance_after),
    reason: row.reason,
    updatedAt: row.created_at,
    createdBy: row.created_by ?? null,
  }));

  return {
    ...base,
    entries,
  };
}

type MatchWriteRow = Omit<MatchRow, "created_at" | "updated_at">;

function toMatchRow(match: Match, seq: number): MatchWriteRow {
  return {
    id: match.id,
    seq,
    match_date: match.date,
    result: match.result ?? "",
    winner: match.winner ?? null,
    duration_sec: match.duration ?? null,
    game_version: match.version ?? "",
    scoring_rule: match.scoringRule ?? "",
    session_standings: Boolean(match.sessionStandings),
    kills_blue: match.kills?.blue ?? null,
    kills_red: match.kills?.red ?? null,
    mvp_ref: match.mvp ?? null,
    ace_ref: match.ace ?? null,
    bans: match.bans ?? null,
    objectives: match.objectives ?? null,
  };
}

function toPlayerRow(
  matchId: string,
  player: MatchPlayer,
  slotOrder: number,
): MatchPlayerRow {
  return {
    match_id: matchId,
    slot_order: slotOrder,
    participant_ref: player.id,
    player_id: player.playerId ?? null,
    display_name: player.name,
    team: player.team ?? null,
    role: player.role ?? "",
    champion: player.champion ?? "",
    portrait: player.portrait ?? null,
    kills: player.kills ?? null,
    deaths: player.deaths ?? null,
    assists: player.assists ?? null,
    opponent_name: player.opponent ?? null,
    grade: player.grade ?? "",
    matchup: player.matchup ?? null,
    delta: player.delta ?? null,
    score_parts: player.scoreParts ?? null,
    stats: player.stats ?? null,
    utility: player.utility ?? null,
    loadout: player.loadout ?? null,
  };
}

function toStandingRow(
  matchId: string,
  standing: SessionStanding,
  idx: number,
): SessionStandingRow {
  return {
    match_id: matchId,
    position: idx,
    rank: standing.rank ?? idx + 1,
    participant_ref: standing.id,
    player_id: standing.playerId ?? null,
    display_name: standing.name,
    rank_before: standing.rankBefore ?? null,
    initial_score: standing.initial ?? null,
    score_before: standing.scoreBefore ?? null,
    score: standing.score ?? 0,
    games: standing.games ?? null,
    pending: Boolean(standing.pending),
    rank_delta: standing.delta ?? null,
    form: standing.form ?? [],
  };
}

export function serializeMatchForDb(
  match: Match,
  seq: number,
): {
  matchRow: MatchWriteRow;
  playerRows: MatchPlayerRow[];
  standingRows: SessionStandingRow[];
} {
  return {
    matchRow: toMatchRow(match, seq),
    playerRows: (match.players ?? []).map((player, slotOrder) =>
      toPlayerRow(match.id, player, slotOrder),
    ),
    standingRows: (match.standings ?? []).map((standing, idx) =>
      toStandingRow(match.id, standing, idx),
    ),
  };
}

function groupByMatch<T extends { match_id: string }>(
  rows: T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.match_id);
    if (group) group.push(row);
    else groups.set(row.match_id, [row]);
  }
  return groups;
}

function hydratePlayer(p: MatchPlayerRow): MatchPlayer {
  return {
    id: p.participant_ref,
    ...(p.player_id ? { playerId: p.player_id } : {}),
    name: p.display_name,
    team:
      p.team === "blue" || p.team === "red" ? (p.team as TeamSide) : undefined,
    role: p.role,
    champion: p.champion,
    ...(p.portrait ? { portrait: p.portrait } : {}),
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    opponent: p.opponent_name,
    grade: p.grade,
    matchup: p.matchup,
    delta: p.delta,
    ...(p.score_parts != null ? { scoreParts: p.score_parts } : {}),
    ...(p.stats != null ? { stats: p.stats } : {}),
    ...(p.utility != null ? { utility: p.utility } : {}),
    ...(p.loadout != null ? { loadout: p.loadout } : {}),
  };
}

export function hydrateStanding(s: SessionStandingRow): SessionStanding {
  return {
    id: s.participant_ref,
    ...(s.player_id ? { playerId: s.player_id } : {}),
    name: s.display_name,
    rank: s.rank,
    rankBefore: s.rank_before,
    initial: s.initial_score,
    scoreBefore: s.score_before,
    score: s.score,
    games: s.games,
    pending: Boolean(s.pending),
    delta: s.rank_delta,
    form: s.form ?? [],
  };
}

function hydrateMatch(
  row: MatchRow,
  players: MatchPlayer[],
  standings: SessionStanding[],
): Match {
  return {
    id: row.id,
    seq: row.seq,
    date: row.match_date,
    result: row.result,
    winner:
      row.winner === "blue" || row.winner === "red"
        ? (row.winner as TeamSide)
        : undefined,
    duration: row.duration_sec,
    version: row.game_version,
    scoringRule: row.scoring_rule,
    sessionStandings: Boolean(row.session_standings),
    ...(row.bans != null ? { bans: row.bans } : {}),
    ...(row.objectives != null ? { objectives: row.objectives } : {}),
    kills: {
      blue: row.kills_blue,
      red: row.kills_red,
    },
    ...(row.mvp_ref != null ? { mvp: row.mvp_ref } : {}),
    ...(row.ace_ref != null ? { ace: row.ace_ref } : {}),
    players,
    standings: withAttendance(standings, { date: row.match_date, scoringRule: row.scoring_rule }),
  };
}

export function hydrateMatches(
  matchRows: MatchRow[],
  playerRows: MatchPlayerRow[],
  standingRows: SessionStandingRow[],
): Match[] {
  const playersByMatch = groupByMatch(playerRows);
  const standingsByMatch = groupByMatch(standingRows);
  return [...matchRows]
    .sort((a, b) => a.seq - b.seq)
    .map((row) =>
      hydrateMatch(
        row,
        [...(playersByMatch.get(row.id) ?? [])]
          .sort((a, b) => a.slot_order - b.slot_order)
          .map(hydratePlayer),
        [...(standingsByMatch.get(row.id) ?? [])]
          .sort((a, b) => a.position - b.position)
          .map(hydrateStanding),
      ),
    );
}

export function serializeSessionReviewForDb(
  review: SessionReview,
): Omit<SessionReviewRow, "updated_at"> {
  return {
    session_date: review.date,
    basis: review.basis ?? null,
    overview: review.overview ?? null,
    item_source: review.itemSource ?? null,
    reviewed_matches: review.reviewedMatches ?? {},
    players: review.players ?? {},
  };
}

export function hydrateSessionReview(row: SessionReviewRow): SessionReview {
  return {
    date: row.session_date,
    ...(row.basis != null ? { basis: row.basis } : {}),
    ...(row.overview != null ? { overview: row.overview } : {}),
    ...(row.item_source != null ? { itemSource: row.item_source } : {}),
    reviewedMatches: row.reviewed_matches ?? {},
    players: row.players ?? {},
  };
}
