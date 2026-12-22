import { describe, expect, it } from "vitest";
import { buildLeaderboard } from "@/lib/domain/leaderboard";
import { ledgerMatches, ledgerRoster } from "./real-ledger";

describe("Leaderboard", () => {
  const board = buildLeaderboard(ledgerMatches(), ledgerRoster());
  const rowOf = (name: string) => board.rows.find((row) => row.name === name);

  it("shows the standings of the latest finalized Session in rank order", () => {
    expect(board.date).toBe("2026-12-17");
    expect(board.rows).toHaveLength(12);
    expect(board.rows.map((row) => row.rank)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(board.rows[0]).toEqual({
      id: "duongdayroyy#1838",
      memberId: "82ccf9ad-5ae3-5446-b38b-826148683dd4",
      name: "duongdayroyy#1838",
      tag: "duongbd",
      rank: 1,
      rankMovement: 2,
      games: 6,
      openingScore: 4.23,
      sessionDelta: 4.44,
      score: 8.67,
      pending: false,
    });
  });

  it("counts a falling rank as negative and leaves an absent Member's score unchanged", () => {
    expect(rowOf("penaldo#haild")).toMatchObject({
      rank: 7,
      rankMovement: -6,
      openingScore: 5.46,
      sessionDelta: -4.4,
      score: 1.06,
    });
    expect(rowOf("HAShinichi#9193")).toMatchObject({
      rankMovement: -1,
      openingScore: 4.9,
      sessionDelta: 0,
      score: 4.9,
    });
  });

  it("names a Member by their primary Riot ID, not the ledger profile label", () => {
    const last = board.rows[11];
    expect(last.id).toBe("Cao Minh (MinhNC)");
    expect(last.name).toBe("Tiên kiếm Yone#VN22");
    expect(last.tag).toBe("minhnc");
  });

  it("lists active Members without an Official Rank by displayed name, without archived ones", () => {
    expect(board.unranked.map((member) => member.name)).toEqual([
      "chucneee#chucc",
      "Des NoMercy#2908",
      "HuyNQ",
      "moriaty#vn2",
      "Ngu nhưng cute#vn2",
      "NoNαмe#6868",
      "saxasada#vn2",
      "soutakun71997#vn2",
    ]);
  });

  it("starts every Member from 0 with no rank movement in the first Session", () => {
    const first = buildLeaderboard(ledgerMatches().slice(0, 2), ledgerRoster());
    expect(first.date).toBe("2026-12-10");
    expect(first.rows[0]).toMatchObject({
      name: "HAShinichi#9193",
      rankMovement: null,
      openingScore: 0,
      sessionDelta: 4.96,
      score: 4.96,
    });
  });

  it("keeps the previous standings while the latest Session is not finalized", () => {
    const midSession = ledgerMatches().slice(0, 3);
    expect(buildLeaderboard(midSession, ledgerRoster()).date).toBe("2026-12-10");
  });

  it("is empty before the first finalized Session", () => {
    const empty = buildLeaderboard([], { revision: 0, members: [], unassigned: [] });
    expect(empty).toEqual({ date: null, rows: [], unranked: [] });
  });
});
