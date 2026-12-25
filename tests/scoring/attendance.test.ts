import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hydrateMatches, serializeMatchForDb } from "@/lib/adapters/supabase/mappers";
import { buildLeaderboard } from "@/lib/domain/leaderboard";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import { tallyHistory } from "@/lib/domain/ledger/session";
import { matchup } from "@/lib/domain/matchup";
import { attendancePenalty, referenceGames, withAttendance } from "@/lib/domain/scoring/attendance";
import { closingStandings } from "@/lib/domain/scoring/closing";
import { leaderboardView } from "@/lib/mcp/admin/views";

const { matches } = parseLedgerMarkdown(readFileSync("lich-su-bang-xep-hang-lol.md", "utf8"));
const last = matches.find(m => m.id === "VN2-1681774590")!;

describe("attendance at the end of a Session", () => {
  it("uses the inclusive 80% threshold, rounds the mean and handles an empty group", () => {
    expect(referenceGames([10, 8, 7, 7], 10)).toBe(9);
    expect(referenceGames([8, 9, 6], 10)).toBe(9);
    expect(referenceGames([6, 7, 6], 10)).toBe(0);
    expect(attendancePenalty(2, 0)).toBe(0);
  });

  it("rounds only the quadratic deduction, never rewards extra appearances", () => {
    expect([1,2,3,4,5,6,7,8,9,10].map(n => attendancePenalty(n, 9))).toEqual([
      7.9, 6.05, 4.44, 3.09, 1.98, 1.11, 0.49, 0.12, 0, 0,
    ]);
    expect(attendancePenalty(6, 8)).toBe(0.63);
    expect(withAttendance(last.standings, last)).toEqual(last.standings);
  });

  it("reproduces both closings and leaves the previous ranks in place mid-session", () => {
    for (const end of [7, 9]) {
      const throughEnd = matches.slice(0, end + 1);
      const closed = closingStandings(tallyHistory(throughEnd), matches.slice(end - 1, end + 1));
      expect(closed).toEqual(matches[end].standings.map(({ form, delta, ...s }) => s));
      const open = buildLeaderboard(matches.slice(0, end), { revision: 0, members: [], unassigned: [] });
      expect(open.date).toBe(matches[end - 2].date);
    }
  });

  it("keeps the raw carry and restores the final score after a database round trip", () => {
    const db = serializeMatchForDb(last, last.seq!);
    const [read] = hydrateMatches([db.matchRow], db.playerRows, db.standingRows);
    expect(read.standings).toEqual(last.standings);
    expect(leaderboardView(read.standings)[7]).toMatchObject({
      rank: 8, scoreBefore: -0.77, sessionDelta: 4.78, rawScore: 4.01, penalty: 3.09, score: 0.92,
    });
    const board = buildLeaderboard([read], { revision: 0, members: [], unassigned: [] });
    expect(board.rows[7]).toMatchObject({ rank: 8, score: 0.92, sessionDelta: 4.78 });
    expect(matchup(read.standings[6], read.standings[7], "A", "A", "2026-12-26"))
      .toBeCloseTo(-0.0432);
  });
});
