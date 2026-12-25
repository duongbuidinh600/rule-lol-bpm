import { describe, expect, it } from "vitest";
import { audit, scoreRows } from "@/lib/domain/analysis/scoring";
import { scorePlayer } from "@/lib/domain/ledger/scoring";
import { parseReplay } from "@/lib/domain/replay";
import { bestGraded, gradeFor, type Grade } from "@/lib/domain/scoring/grades";
import { rankAdjustment } from "@/lib/domain/scoring/rank-adjustment";
import { matchScore } from "@/lib/domain/scoring/match-score";
import { performanceScores, type ScoredRole } from "@/lib/domain/scoring/performance";
import type { SessionStanding } from "@/lib/domain/types";
import { recordedMatches, replays } from "./replay-fixture";

const table = (size: number, tied: Record<number, number> = {}) =>
  new Map(
    Array.from({ length: size }, (_, i): [string, SessionStanding] => {
      const rank = tied[i + 1] ?? i + 1;
      return [
        `p${i + 1}`,
        {
          id: `p${i + 1}`, name: `p${i + 1}`, rank, rankBefore: null, initial: null,
          scoreBefore: 0, score: 10 - rank, games: 5, pending: false,
        },
      ];
    }),
  );

function score(
  rank: number | null, grade: Grade, role: ScoredRole, won: boolean, matchup = 0,
  opponentRank: number | null = null,
) {
  return matchScore({
    date: "2026-12-25", id: rank ? `p${rank}` : "new", grade, role, won, matchup, opponentRank, opening: table(12),
  });
}

describe("performance scores and grades of the real replays", () => {
  const recorded = new Map(recordedMatches().map((match) => [match.id, match]));

  for (const [id, replay] of Object.entries(replays())) {
    it(`gives the recorded scores, grades, MVP, and ACE of ${id}`, () => {
      const match = recorded.get(id)!;
      const people = parseReplay(replay.participants);
      const scores = performanceScores(people, replay.gameLength);
      const graded = people.map((person, i) => ({
        ...person, performance: scores[i], grade: gradeFor(person.role, scores[i]),
      }));
      for (const person of graded) {
        const row = match.players.find((p) => p.team === person.team && p.role === person.role)!;
        expect(person.grade, row.name).toBe(row.grade);
        // The first two Sessions rounded the parts of a jungle or Support score differently.
        const tolerance = match.date < "2026-12-22" ? 0.004 : 1e-7;
        const difference = Math.abs(person.performance - row.scoreParts!.performance!);
        expect(difference, row.name).toBeLessThan(tolerance);
      }
      const nameOf = (ref?: string) => match.players.find((p) => p.id === ref)!;
      const mvp = bestGraded(graded.filter((p) => p.team === match.winner));
      const ace = bestGraded(graded.filter((p) => p.team !== match.winner));
      expect([mvp.team, mvp.role]).toEqual([nameOf(match.mvp).team, nameOf(match.mvp).role]);
      expect([ace.team, ace.role]).toEqual([nameOf(match.ace).team, nameOf(match.ace).role]);
    });
  }

  it("reads the grade from the highest limit down, on the unrounded score", () => {
    expect(gradeFor("Mid", 7.9)).toBe("S+");
    expect(gradeFor("Mid", 7.8999999)).toBe("S");
    expect(gradeFor("Mid", 2.59)).toBe("D");
    expect(gradeFor("Support", 52.8)).toBe("B");
    expect(gradeFor("Rừng", 39.29)).toBe("D");
  });
});

describe("opening rank gap from December 25", () => {
  it.each([
    [0, 0], [1, 0], [2, 0], [3, 15], [4, 15], [5, 25],
    [6, 25], [7, 35], [8, 35], [9, 40], [15, 40],
  ])("adjusts only the higher player for a gap of %i", (gap, percent) => {
    const adjust = (rank: number, other: number, points: number) =>
      rankAdjustment("2026-12-25", rank, other, points).factor;
    expect(adjust(5, 5 + gap, 1)).toBe((100 - percent) / 100);
    expect(adjust(5, 5 + gap, -1)).toBe((100 + percent) / 100);
    expect(adjust(5 + gap, 5, 1)).toBe(1);
    expect(adjust(5 + gap, 5, -1)).toBe(1);
    expect(adjust(5, 5 + gap, 0)).toBe(1);
  });

  it("uses the higher rate once, including when the rates tie", () => {
    expect(rankAdjustment("2026-12-25", 1, 5, 1)).toEqual({ factor: 0.8 });
    expect(rankAdjustment("2026-12-25", 2, 5, -1)).toEqual({ factor: 1.15 });
    expect(rankAdjustment("2026-12-25", 1, 8, 1)).toEqual({ factor: 0.65, gap: 7 });
    expect(rankAdjustment("2026-12-25", 1, null, 1)).toEqual({ factor: 1 });
    expect(rankAdjustment("2026-12-25", null, 10, 1)).toEqual({ factor: 1 });
  });

  it.each([
    [1, 0.80, 1.20], [2, 0.85, 1.15], [3, 0.90, 1.10], [4, 0.95, 1.05],
  ])("uses rank %i's own rate against each other Top 4 member", (rank, gain, loss) => {
    for (const other of [1, 2, 3, 4]) {
      if (rank === other) continue;
      expect(rankAdjustment("2026-12-25", rank, other, 2)).toEqual({ factor: gain });
      expect(rankAdjustment("2026-12-25", rank, other, -2)).toEqual({ factor: loss });
      expect(rankAdjustment("2026-12-25", rank, other, 0)).toEqual({ factor: 1 });
      expect(rankAdjustment("2026-12-24", rank, other, 2, "2026-12-25")).toEqual({ factor: 1 });
    }
    expect(rankAdjustment("2026-12-25", rank, rank, 1)).toEqual({ factor: 1 });
  });

  it("keeps the 5% rate for rank 4 vs 5 or 6, respecting the historical exception", () => {
    for (const other of [5, 6]) {
      expect(rankAdjustment("2026-12-25", 4, other, 2).factor).toBe(0.95);
      expect(rankAdjustment("2026-12-25", 4, other, -2).factor).toBe(1.05);
      expect(rankAdjustment("2026-12-25", other, 4, 2).factor).toBe(1);
      expect(rankAdjustment("2026-12-24", 4, other, 2, "2026-12-25").factor).toBe(1);
    }
    expect(rankAdjustment("2026-12-25", 4, 7, 2)).toEqual({ factor: 0.85, gap: 3 });
    expect(rankAdjustment("2026-12-25", 4, 5, 0).factor).toBe(1);
  });

  it("checks the rank 4 factor on ledger import and shows it in the breakdown", () => {
    const opening = table(12);
    const match = { ...recordedMatches()[0], date: "2026-12-25" };
    const p = {
      ...match.players[0], id: "p4", name: "p4", opponent: "p5", grade: "A", role: "Top",
      matchup: 0.04, delta: 1.09,
      scoreParts: { base: 0.8, result: 0.25, matchup: 0.04, multiplier: 1.05 },
    };
    const opponent = { ...p, id: "p5", name: "p5", opponent: "p4", grade: "B", team: "red" as const };
    match.players = [{ ...p, team: "blue" }, opponent];
    const { player } = scorePlayer({ match, opening }, match.players[0]);
    expect(player.scoreParts?.responsibilityMultiplier).toBe(0.95);
    expect(audit(player).agrees).toBe(true);
    expect(scoreRows(player)).toContainEqual(["Trách nhiệm Top 1–4", "×0,95"]);
    expect(() => scorePlayer({ match, opening }, { ...match.players[0], delta: 1.14 }))
      .toThrow("không khớp");
  });

  it("gives rank 4 vs 11 a total of +1.98 for S and A wins without changing Dec 24", () => {
    for (const [grade, oldPoints, points] of [["S", 1.94, 1.26], ["A", 1.10, 0.72]] as const) {
      expect(score(4, grade, "Top", true, 0, 11).delta).toBe(points);
      expect(matchScore({
        date: "2026-12-24", id: "p4", grade, role: "Top", won: true,
        matchup: 0, opponentRank: 11, opening: table(12),
      }).delta).toBe(oldPoints);
    }
  });
});

describe("match score: the worked examples of the rules", () => {
  it.each([
    ["rank 1 loses with B", score(1, "B", "Mid", false), -1],
    ["rank 1 vs rank 4 uses 20% over a 15% gap", score(1, "B", "Mid", false, -0.2, 4), -1.44],
    ["rank 1 vs rank 5 gets a larger loss", score(1, "B", "Mid", false, -0.2, 5), -1.44],
    ["rank 1 vs rank 5 gets a smaller gain before rounding", score(1, "S", "Mid", true, 0, 5), 1.55],
    ["rank 1 gets less even with a positive score on a loss", score(1, "A", "Top", false, 0, 6), 0.43],
    ["a negative score on a win is amplified", score(1, "B", "Top", true, 0, 5), -0.6],
    ["the Support multiplier applies first", score(1, "A", "Support", true, 0, 12), 0.5],
    ["the loss cap still applies", score(1, "C", "Rừng", false, -0.5, 7), -2.5],
    ["rank 2 loses 15% more", score(2, "B", "Mid", false, 0, 5), -0.86],
    ["rank 2 gains 15% less", score(2, "S", "Mid", true, 0, 5), 1.65],
    ["rank 3 loses 15% more for a three-place gap", score(3, "B", "Top", false, -0.2, 6), -0.81],
    ["rank 3 gains 10% less", score(3, "S", "Top", true, 0, 5), 1.75],
    ["rank 2 vs rank 4 gains a win but loses 15% more", score(2, "B", "Mid", true, 0, 4), -0.29],
    ["rank 3 vs rank 4 loses 10% more", score(3, "B", "Mid", false, 0, 4), -0.55],
    ["rank 3 keeps zero", score(3, "B", "Top", true, 0, 5), 0],
    ["rank 4 loses 5% more against rank 5", score(4, "B", "Top", false, 0, 5), -0.26],
    ["rank 4 gains 5% less against rank 6", score(4, "A", "Top", true, 0, 6), 1.05],
    ["the opponent is unaffected", score(5, "B", "Mid", true, 0.2, 1), 0.47],
    ["rank 2 wins with B", score(2, "B", "Support", true), -0.25],
    ["rank 3 loses with B and a matchup penalty", score(3, "B", "Top", false, -0.2), -0.7],
    ["rank 4 keeps the balanced B base", score(4, "B", "Top", false), -0.25],
    ["rank 2 loses with C", score(2, "C", "Top", false), -1.5],
    ["rank 6 loses with C", score(6, "C", "Top", false), -1],
    ["rank 9 wins with A+ as ADC", score(9, "A+", "ADC", true), 1.84],
    ["rank 10 of 12 wins with A in the jungle, by the 8-10 group", score(10, "A", "Rừng", true), 1.42],
    ["the last of 12 wins with S and +0.40 as ADC, without a cap", score(12, "S", "ADC", true, 0.4), 3.54],
    ["the last of 12 with B and X = 0", score(12, "B", "ADC", true, -0.25), 0.25],
    ["the last of 12 with C and X = -1", score(12, "C", "ADC", false), -0.6],
    ["the last of 12 with D and X = -1.5", score(12, "D", "ADC", true, -0.25), -1.13],
    ["a newcomer uses the balanced column", score(null, "C", "Mid", false), -1],
    ["the usual cap", score(5, "S+", "Mid", true, 0.4), 2.5],
    ["a support multiplier on a positive sum", score(5, "S", "Support", true), 1.48],
    ["no multiplier on a negative sum", score(5, "C", "Support", false), -1],
  ])("%s", (_name, result, expected) => {
    expect(result.delta).toBe(expected);
  });

  it.each([
    [1, -0.75, -1.5, -2.25],
    [2, -0.5, -1.25, -2],
    [3, -0.25, -1, -1.75],
    [4, 0, -0.75, -1.5],
  ])("sets B/C/D base points by opening rank %i without reducing A", (rank, b, c, d) => {
    const grades: Grade[] = ["B", "C", "D", "A"];
    const bases = (date: string) => grades.map((grade) => matchScore({
      date, id: `p${rank}`, grade, role: "Mid", won: false, matchup: 0, opponentRank: null, opening: table(12),
    }).base);
    expect(bases("2026-12-25")).toEqual([b, c, d, 0.8]);
    expect(bases("2026-12-24")).toEqual(
      rank <= 3 ? [0, -1.25, -2, 0.8] : [0, -0.75, -1.5, 0.8],
    );
  });

  it("refuses to guess the priority of people tied in the bottom three", () => {
    expect(() =>
      matchScore({
        date: "2026-12-25", id: "p11", grade: "A", role: "Top", won: true, matchup: 0,
        opponentRank: 1, opening: table(12, { 12: 11 }),
      }),
    ).toThrow(/tied/);
  });
});

describe("parseReplay", () => {
  const people = () => Object.values(replays())[0].participants;
  const edit = (index: number, patch: object) =>
    people().map((p, i) => (i === index ? { ...p, ...patch } : p));

  it.each([
    ["nine people", people().slice(1), /10 participants/],
    ["two people in one role", edit(0, { TEAM_POSITION: "JUNGLE" }), /one of each position/],
    ["no single winner", edit(0, { WIN: people()[0].WIN === "Win" ? "Fail" : "Win" }), /winner/],
    ["the same Riot ID twice", edit(0, {
      RIOT_ID_GAME_NAME: people()[1].RIOT_ID_GAME_NAME,
      RIOT_ID_TAG_LINE: people()[1].RIOT_ID_TAG_LINE,
    }), /twice/],
    ["more kills than the other team died", edit(0, { CHAMPIONS_KILLED: "99" }), /kills/],
  ])("refuses %s", (_name, rows, message) => {
    expect(() => parseReplay(rows)).toThrow(message);
  });
});
