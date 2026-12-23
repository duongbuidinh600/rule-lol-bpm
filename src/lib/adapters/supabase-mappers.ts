import type {
  DailyLineup,
  FundEntry,
  FundEntryKind,
  ItemSource,
  LineupMode,
  Match,
  MatchBans,
  MatchObjectives,
  MatchPlayer,
  MatchPlayerLoadout,
  MatchPlayerStats,
  MatchPlayerUtility,
  MatchScoreParts,
  Member,
  MemberRole,
  Roster,
  SessionPlayerReview,
  SessionReview,
  SessionStanding,
  TeamSide,
  TeamFundState,
} from "@/lib/domain/types";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";

export interface RosterMetaRow {
  id: number;
  revision: number;
  updated_at?: string;
}

export interface PlayerRow {
  id: string;
  name: string;
  source_name: string;
  tag: string;
  tag_key: string | null;
  roles: string[] | null;
  estimated_rank: number | string | null;
  archived: boolean;
  sort_order: number;
  updated_at?: string;
  updated_by?: string | null;
}

export interface PlayerAccountRow {
  player_id: string;
  riot_id: string;
  riot_id_key: string;
  position: number;
}

export interface UnassignedAccountRow {
  riot_id_key: string;
  riot_id: string;
  created_at?: string;
}

export interface DailyLineupRow {
  match_date: string;
  blue_member_ids: string[];
  red_member_ids: string[];
  mode: string;
  blue_slots: number[] | null;
  revision: number;
  updated_at: string;
  updated_by?: string | null;
}

export interface FundEntryRow {
  id: number | string;
  revision: number;
  kind: string;
  amount: number | string;
  delta: number | string;
  balance_after: number | string;
  reason: string;
  created_at: string;
  created_by?: string | null;
}

export interface MatchRow {
  id: string;
  seq: number;
  match_date: string;
  result: string;
  winner: string | null;
  duration_sec: number | null;
  game_version: string;
  scoring_rule: string;
  session_standings: boolean;
  kills_blue: number | null;
  kills_red: number | null;
  mvp_ref: string | null;
  ace_ref: string | null;
  bans: MatchBans | null;
  objectives: MatchObjectives | null;
  created_at?: string;
  updated_at?: string;
}

export interface MatchPlayerRow {
  match_id: string;
  slot_order: number;
  participant_ref: string;
  player_id: string | null;
  display_name: string;
  team: string | null;
  role: string;
  champion: string;
  portrait: string | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  opponent_name: string | null;
  grade: string;
  matchup: number | null;
  delta: number | null;
  score_parts: MatchScoreParts | null;
  stats: MatchPlayerStats | null;
  utility: MatchPlayerUtility | null;
  loadout: MatchPlayerLoadout | null;
}

export interface SessionStandingRow {
  match_id: string;
  position: number;
  rank: number;
  participant_ref: string;
  player_id: string | null;
  display_name: string;
  rank_before: number | null;
  initial_score: number | null;
  score_before: number | null;
  score: number;
  games: number | null;
  pending: boolean;
  rank_delta: number | null;
  form: string[] | null;
}

export interface SessionReviewRow {
  session_date: string;
  basis: string | null;
  overview: string[] | null;
  item_source: ItemSource | null;
  reviewed_matches: Record<string, string> | null;
  players: Record<string, SessionPlayerReview> | null;
  updated_at?: string;
}

export interface SeedDailyLineupRecord {
  matchDate: string;
  blueMemberIds: string[];
  redMemberIds: string[];
  mode: LineupMode;
  blueSlots: number[] | null;
  revision: number;
  updatedAt?: string;
}

export interface SeedFundEntryRecord {
  revision: number;
  kind: FundEntryKind;
  amount: number;
  delta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface SeedMutableDataInput {
  roster?: Roster;
  dailyLineups?: SeedDailyLineupRecord[];
  fundEntries?: SeedFundEntryRecord[];
}

export interface SeedMutableDataResult {
  playersCount: number;
  accountsCount: number;
  unassignedCount: number;
  rosterRevision: number | null;
  /** True when the stored roster was already seeded and was left unchanged. */
  rosterSkipped: boolean;
  lineupsCount: number;
  fundEntriesCount: number;
}

export interface PostgrestLikeError {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function toNullableUuid(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return UUID_REGEX.test(trimmed) ? trimmed : null;
}

export function isPostgrestConflict(error: PostgrestLikeError): boolean {
  return (
    error.details === "CONFLICT" ||
    Boolean(error.message?.startsWith("CONFLICT:"))
  );
}

export function isPostgrestValidation(error: PostgrestLikeError): boolean {
  return (
    error.details === "VALIDATION" ||
    Boolean(error.message?.startsWith("VALIDATION:")) ||
    error.code === "23514" ||
    error.code === "22P02"
  );
}

export function mapPostgrestError(
  error: PostgrestLikeError,
  options?: { roster?: Roster; revision?: number },
): Error {
  const rawMessage = (error.message ?? "Database error").trim();
  if (isPostgrestConflict(error)) {
    const clean = rawMessage.replace(/^CONFLICT:\s*/, "");
    return new StoreConflictError(clean, options);
  }
  if (isPostgrestValidation(error)) {
    const clean = rawMessage.replace(/^VALIDATION:\s*/, "");
    return new StoreValidationError(clean);
  }
  return new Error(rawMessage);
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
    blue: blueIds.map((id) => memberNamesById.get(id) ?? id),
    red: redIds.map((id) => memberNamesById.get(id) ?? id),
    memberIds: [...blueIds, ...redIds],
    mode: row.mode === "custom" ? "custom" : "slots",
    blueSlots: row.blue_slots ? row.blue_slots.map(Number) : null,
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
    standings,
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
