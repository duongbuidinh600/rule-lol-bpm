import { DETAILED_CHAMPIONS } from "@/lib/mcp/profile-view";

/**
 * The calling model has never heard of this group. These texts, together with the
 * tool descriptions, are all it knows about the rules.
 */
export const RANK_TERMS =
  "Official Rank (officialRank) is a Member's position on the group's own Leaderboard of custom matches; 1 is the strongest. " +
  "Estimated Rank (estimatedRank) is a position an Admin guessed for a Member who has no Official Rank yet, on the same scale; it is less reliable. " +
  "Neither is a Riot solo-queue rank.";

export const SLOT_TERM =
  "A Slot is a Member's position from 1 (strongest) to 10 among the ten people playing that day, ordered by Official Rank, then Estimated Rank.";

export const PROFILE_TERMS =
  "In a Member Profile, roles lists preferred roles (TOP, JUNGLE, MID, ADC, SUPPORT), while Match data writes the roles played as Top, Rừng (jungle), Mid, ADC, Support. " +
  "score is the Member's cumulative Leaderboard points and delta the points one Match added or removed. " +
  "Performance grades run D, C, B, A, A+, S, S+ from worst to best; grade lists are oldest first, recentMatches newest first. winRate is a percentage. " +
  `championStats holds the ${DETAILED_CHAMPIONS} most played champions and otherChampions names the rest.`;

export const INSTRUCTIONS = [
  "Read-only data about BPM LoL, a group of friends who play their own 5v5 Summoner's Rift custom matches. A Member is one person in the group; a Session is one match day in Vietnam time.",
  RANK_TERMS,
  SLOT_TERM,
  "Judge how strong a player is only from this server's data. Never look up or use Riot solo-queue ranks.",
  "To build teams for ten people, call prepare_team_split once: it already includes all ten Member Profiles.",
  "Nothing can be changed here. Only an Admin can confirm the Daily Lineup, on the group's website.",
  "Names and Session Reviews are in Vietnamese. Keep names exactly as written, including accents.",
].join("\n");
