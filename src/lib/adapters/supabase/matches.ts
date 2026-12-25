import type { SupabaseClient } from "@supabase/supabase-js";
import { withAttendance } from "@/lib/domain/scoring/attendance";
import type { Match } from "@/lib/domain/types";
import type {
  LatestStandingsSnapshot,
  ListMatchesOptions,
  ReplaceMatchesOptions,
  ReplaceMatchesResult,
} from "@/lib/ports/store";
import { mapPostgrestError } from "./errors";
import { hydrateMatches, hydrateStanding, serializeMatchForDb } from "./mappers";
import type { MatchPlayerRow, MatchRow, SessionStandingRow } from "./rows";
import { fetchAllRows } from "./query";

const MATCH_COLUMNS =
  "id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule, session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives";

/** What every page needs about a player of a Match. */
const PLAYER_COLUMNS =
  "match_id, slot_order, participant_ref, player_id, display_name, team, role, champion, portrait, kills, deaths, assists, opponent_name, grade, matchup, delta";

/** Most of a player row's bytes; only the Match and analysis views read them. */
const PLAYER_DETAIL_COLUMNS = "score_parts, stats, utility, loadout";

const STANDING_COLUMNS =
  "match_id, position, rank, participant_ref, player_id, display_name, rank_before, initial_score, score_before, score, games, pending, rank_delta, form";

async function hydrateMatchRows(
  client: SupabaseClient,
  matchRows: MatchRow[],
  { playerDetail = true }: ListMatchesOptions = {},
): Promise<Match[]> {
  if (matchRows.length === 0) return [];
  const playerColumns = playerDetail
    ? `${PLAYER_COLUMNS}, ${PLAYER_DETAIL_COLUMNS}`
    : PLAYER_COLUMNS;
  const matchIds = matchRows.map((m) => m.id);
  const [playerRows, standingRows] = await Promise.all([
    fetchAllRows<MatchPlayerRow>((from, to) =>
      client
        .from("match_players")
        .select(playerColumns)
        .in("match_id", matchIds)
        .order("match_id", { ascending: true })
        .order("slot_order", { ascending: true })
        .range(from, to),
    ),
    fetchAllRows<SessionStandingRow>((from, to) =>
      client
        .from("session_standings")
        .select(STANDING_COLUMNS)
        .in("match_id", matchIds)
        .order("match_id", { ascending: true })
        .order("position", { ascending: true })
        .range(from, to),
    ),
  ]);

  return hydrateMatches(matchRows, playerRows, standingRows);
}

export async function listMatches(
  client: SupabaseClient,
  options: ListMatchesOptions = {},
): Promise<Match[]> {
  const matchRows = await fetchAllRows<MatchRow>((from, to) =>
    client
      .from("matches")
      .select(MATCH_COLUMNS)
      .order("seq", { ascending: true })
      .range(from, to),
  );
  return hydrateMatchRows(client, matchRows, options);
}

export async function getLastMatch(
  client: SupabaseClient,
): Promise<Match | null> {
  const { data, error } = await client
    .from("matches")
    .select(MATCH_COLUMNS)
    .order("seq", { ascending: false })
    .limit(1);

  if (error) throw mapPostgrestError(error);
  const hydrated = await hydrateMatchRows(client, (data as MatchRow[]) ?? [], {
    playerDetail: false,
  });
  return hydrated[0] ?? null;
}

export async function getMatchById(
  client: SupabaseClient,
  id: string,
): Promise<Match | null> {
  const { data, error } = await client
    .from("matches")
    .select(MATCH_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw mapPostgrestError(error);
  if (!data) return null;

  const hydrated = await hydrateMatchRows(client, [data as MatchRow]);
  return hydrated[0] ?? null;
}

export async function listMatchesByDate(
  client: SupabaseClient,
  date: string,
): Promise<Match[]> {
  const { data, error } = await client
    .from("matches")
    .select(MATCH_COLUMNS)
    .eq("match_date", date)
    .order("seq", { ascending: true });

  if (error) throw mapPostgrestError(error);
  return hydrateMatchRows(client, (data as MatchRow[]) ?? []);
}

export async function getLatestStandings(
  client: SupabaseClient,
  beforeDate?: string,
): Promise<LatestStandingsSnapshot | null> {
  const query = client
    .from("matches")
    .select("id, match_date, scoring_rule")
    .eq("session_standings", true);
  if (beforeDate) query.lt("match_date", beforeDate);
  const { data: latestMatch, error: matchErr } = await query
    .order("seq", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (matchErr) throw mapPostgrestError(matchErr);
  if (!latestMatch) return null;

  const { data: standingRows, error: standingErr } = await client
    .from("session_standings")
    .select(STANDING_COLUMNS)
    .eq("match_id", latestMatch.id)
    .order("position", { ascending: true });

  if (standingErr) throw mapPostgrestError(standingErr);
  const rows = (standingRows as SessionStandingRow[]) ?? [];
  if (rows.length === 0) return null;

  return {
    date: latestMatch.match_date as string,
    matchId: latestMatch.id as string,
    standings: withAttendance(rows.map(hydrateStanding), {
      date: latestMatch.match_date, scoringRule: latestMatch.scoring_rule,
    }),
  };
}

/** One RPC, so that Postgres applies the whole history in a single transaction. */
export async function replaceMatches(
  client: SupabaseClient,
  matches: Match[],
  options: ReplaceMatchesOptions = {},
): Promise<ReplaceMatchesResult> {
  const serialized = matches.map((match, idx) =>
    serializeMatchForDb(match, match.seq ?? idx + 1),
  );
  const { data, error } = await client.rpc("replace_match_history", {
    p_matches: serialized.map((s) => s.matchRow),
    p_players: serialized.flatMap((s) => s.playerRows),
    p_standings: serialized.flatMap((s) => s.standingRows),
    p_allow_removal: Boolean(options.allowRemoval),
  });
  if (error) throw mapPostgrestError(error);
  return {
    importedCount: matches.length,
    removedIds: (data as string[] | null) ?? [],
  };
}
