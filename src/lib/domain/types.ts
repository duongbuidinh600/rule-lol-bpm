export type TeamSide = "blue" | "red";

export type MemberRole = "TOP" | "JUNGLE" | "MID" | "ADC" | "SUPPORT";

export type LineupMode = "slots" | "custom";

export type FundEntryKind = "income" | "expense" | "balance";

export interface Member {
  id: string;
  name: string;
  sourceName: string;
  tag: string;
  accounts: string[];
  roles: MemberRole[];
  archived: boolean;
  estimatedRank?: number | null;
}

export interface Roster {
  revision: number;
  members: Member[];
  unassigned: string[];
}

export interface EquipmentRef {
  name: string;
  src?: string;
}

export interface RuneRef extends EquipmentRef {
  id: number;
}

export interface MatchScoreParts {
  topFourMatchup?: boolean;
  responsibilityMultiplier?: number;
  /** Historical Top 1–3 corrections retain their original score breakdown. */
  topThreeMultiplier?: number;
  rankGap?: { places: number; multiplier: number };
  performance?: number | null;
  base: number | null;
  result: number | null;
  matchup: number | null;
  multiplier: number | null;
  priority?: number;
  noUpperCap?: boolean;
}

export interface MatchPlayerStats {
  gold: number | null;
  cs: number | null;
  damage: number | null;
  vision: number | null;
}

export interface MatchPlayerUtility {
  cc: number | null;
  heal: number | null;
  shield: number | null;
  dead: number | null;
  epicDamage: number | null;
  epic: number | null;
}

export interface MatchPlayerLoadout {
  level: number | null;
  items: EquipmentRef[];
  roleItem?: EquipmentRef;
  spells: EquipmentRef[];
  runes: RuneRef[];
  primaryPath: number | null;
  secondaryPath: number | null;
  shards?: Array<number | null>;
}

export interface MatchPlayer {
  /** Participant reference from the Markdown ledger (used in Source Fingerprint and Session Reviews). */
  id: string;
  /** Canonical Member ID when resolved in Postgres/roster. */
  playerId?: string | null;
  name: string;
  team: TeamSide | undefined;
  role: string;
  champion: string;
  portrait?: string;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  opponent: string | null;
  grade: string;
  matchup: number | null;
  delta: number | null;
  scoreParts?: MatchScoreParts;
  stats?: MatchPlayerStats;
  utility?: MatchPlayerUtility;
  loadout?: MatchPlayerLoadout;
}

export interface MatchBan {
  name: string;
  portrait: string;
}

export interface MatchBans {
  blue: MatchBan[];
  red: MatchBan[];
}

export interface TeamObjectives {
  tru: number | null;
  rong: number | null;
  baron: number | null;
  su_gia: number | null;
  bo_hu_khong: number | null;
  rong_ngan_tuoi: number | null;
}

export interface MatchObjectives {
  blue?: TeamObjectives;
  red?: TeamObjectives;
}

export interface SessionStanding {
  /** Participant reference from the Markdown ledger. */
  id: string;
  /** Canonical Member ID when resolved in Postgres/roster. */
  playerId?: string | null;
  name: string;
  rank: number | null;
  rankBefore: number | null;
  initial: number | null;
  /** Raw cumulative points, before any attendance deduction. */
  scoreBefore: number | null;
  score: number | null;
  attendance?: { reference: number; penalty: number; finalScore: number };
  games: number | null;
  pending: boolean;
  /** Rank movement (positive means moved up), null if new to the Leaderboard. */
  delta?: number | null;
  /** Chronological grade history up to this Session. */
  form?: string[];
}

export interface Match {
  id: string;
  seq?: number;
  date: string;
  result: string;
  winner: TeamSide | undefined;
  duration: number | null;
  version: string;
  scoringRule: string;
  sessionStandings: boolean;
  bans?: MatchBans;
  objectives?: MatchObjectives;
  kills: {
    blue: number | null;
    red: number | null;
  };
  /** Participant reference of MVP. */
  mvp?: string;
  /** Participant reference of ACE. */
  ace?: string;
  players: MatchPlayer[];
  standings: SessionStanding[];
}

export interface ItemSource {
  patch: string;
  url: string;
}

export interface SessionBuildReview {
  status: string;
  text: string;
}

export interface SessionMatchReview {
  title: string;
  text: string;
  build?: SessionBuildReview;
}

export interface SessionPlayerReview {
  title: string;
  summary: string;
  review: string;
  matches: Record<string, SessionMatchReview>;
}

export interface SessionReview {
  date: string;
  basis?: string;
  overview?: string[];
  itemSource?: ItemSource;
  reviewedMatches: Record<string, string>;
  /** Keyed by participant_ref. */
  players: Record<string, SessionPlayerReview>;
}

/** Frozen at confirmation, in the same order as memberIds (Blue, then Red). */
export interface BalanceSnapshot {
  players: { slot: number; rank: number; score: number }[];
  blueTotal: number;
  redTotal: number;
  gap: number;
  tiedSplits: number;
  repeatedPairs: number | null;
}

export interface DailyLineup {
  balance?: BalanceSnapshot;
  date?: string;
  blue: string[];
  red: string[];
  memberIds: string[];
  mode: LineupMode;
  blueSlots: number[] | null;
  revision: number;
  updatedAt?: string;
}

export interface FundEntry {
  id?: string;
  revision: number;
  kind?: FundEntryKind;
  amount?: number;
  delta: number | null;
  balance: number;
  reason: string;
  updatedAt: string;
  createdBy?: string | null;
}

export interface TeamFundState {
  balance: number | null;
  revision: number;
  updatedAt: string | null;
  entries?: FundEntry[];
}

export interface RankedMember {
  id: string;
  memberId?: string;
  name: string;
  tag: string;
  rank: number | null;
  estimated: boolean;
  score: number | null;
  games: number;
}

export interface ReferenceSplitSlot {
  id: string;
  name: string;
  slot: number;
  rank: number | null;
  estimated: boolean;
}

export interface ReferenceSplitRow {
  blue: ReferenceSplitSlot;
  red: ReferenceSplitSlot;
}

export interface LineupClipboardTable {
  html: string;
  text: string;
}

export interface ReferenceSplit {
  blue: ReferenceSplitSlot[];
  red: ReferenceSplitSlot[];
  order: ReferenceSplitSlot[];
  rows: ReferenceSplitRow[];
  blueSlots: number[];
  redSlots: number[];
  clipboard: LineupClipboardTable;
}

export interface AttendeeCandidate {
  id: string;
  name: string;
  tag: string;
  accounts: string[];
}

export interface AttendeeMatchItem {
  input: string;
  member: Member;
}

export interface AttendeeUnmatchedItem {
  input: string;
  suggestions: AttendeeCandidate[];
}

export interface AttendeeAmbiguousItem {
  input: string;
  candidates: AttendeeCandidate[];
}

export interface AttendeeDuplicateItem {
  memberId: string;
  memberName: string;
  inputs: string[];
}

export interface AttendeeMatchResult {
  matched: AttendeeMatchItem[];
  unmatched: AttendeeUnmatchedItem[];
  ambiguous: AttendeeAmbiguousItem[];
  duplicates: AttendeeDuplicateItem[];
}

export interface MemberRoleAggregate {
  role: string;
  games: number;
  wins: number;
  losses: number;
  /** Win percentage on a 0..100 scale rounded to 1 decimal place. */
  winRate: number;
  avgKills: number | null;
  avgDeaths: number | null;
  avgAssists: number | null;
  avgKda: number | null;
  avgGold: number | null;
  avgCs: number | null;
  avgCsPerMinute: number | null;
  avgDamage: number | null;
  avgDamagePerMinute: number | null;
  avgVision: number | null;
  grades: string[];
}

export interface MemberChampionAggregate {
  champion: string;
  games: number;
  wins: number;
  losses: number;
  /** Win percentage on a 0..100 scale rounded to 1 decimal place. */
  winRate: number;
  avgKills: number | null;
  avgDeaths: number | null;
  avgAssists: number | null;
  avgKda: number | null;
  avgGold: number | null;
  avgCs: number | null;
  avgCsPerMinute: number | null;
  avgDamage: number | null;
  avgDamagePerMinute: number | null;
  avgVision: number | null;
  grades: string[];
}

export interface MemberRecentMatch {
  matchId: string;
  date: string;
  team: TeamSide | null;
  role: string;
  champion: string;
  winner: TeamSide | null;
  won: boolean | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kda: string;
  grade: string;
  delta: number | null;
  opponent: string | null;
  stats: {
    gold: number | null;
    cs: number | null;
    csPerMinute: number | null;
    damage: number | null;
    damagePerMinute: number | null;
    vision: number | null;
  };
}

export interface MemberLatestSessionReview {
  date: string;
  title: string;
  summary: string;
  review: string;
}

/**
 * The Member Profile: aggregated internal BPM LoL performance of an active Member.
 * Never includes external Riot solo-queue rank.
 */
export interface MemberProfile {
  id: string;
  name: string;
  sourceName: string;
  tag: string;
  accounts: string[];
  roles: MemberRole[];
  officialRank: number | null;
  estimatedRank: number | null;
  score: number | null;
  leaderboardGames: number;
  games: number;
  wins: number;
  losses: number;
  /** Win percentage on a 0..100 scale rounded to 1 decimal place, or null if 0 games. */
  winRate: number | null;
  recentForm: string[];
  roleStats: MemberRoleAggregate[];
  championStats: MemberChampionAggregate[];
  recentMatches: MemberRecentMatch[];
  latestSessionReview: MemberLatestSessionReview | null;
}
