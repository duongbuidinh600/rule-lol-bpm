import { describe, expect, it } from "vitest";
import { awardOf, kdaRatio, statMaxima, teamGroups } from "@/lib/domain/match-view";
import type { Match } from "@/lib/domain/types";
import { ledgerMatches } from "./real-ledger";

const match = (): Match => ledgerMatches().find((m) => m.id === "VN2-1673122202")!;
const player = (name: string) => match().players.find((p) => p.name === name)!;

describe("Match detail view", () => {
  it("groups Blue before Red, each sorted Top to Support", () => {
    const shuffled = { ...match(), players: [...match().players].reverse() };
    expect(
      teamGroups(shuffled).map((team) => [team.side, team.players.map((p) => p.name)]),
    ).toEqual([
      [
        "blue",
        [
          "HAShinichi#9193",
          "JustLikeThat#4590",
          "Dont Lie Me#vn2",
          "Tiên kiếm Yone#VN22",
          "dangcapso1bpm#4648",
        ],
      ],
      [
        "red",
        [
          "Lào gì cũng tôn#5176",
          "duongdayroyy#1838",
          "DOI LA BE KHO#9268",
          "penaldo#haild",
          "MR RYZE#8330",
        ],
      ],
    ]);
  });

  it("tallies each team's result and totals", () => {
    const [blue, red] = teamGroups(match());
    expect(blue).toMatchObject({
      won: false,
      kills: 8,
      totals: { gold: 45241, cs: 835, damage: 61610, vision: 166 },
    });
    expect(red).toMatchObject({
      won: true,
      kills: 27,
      totals: { gold: 60361, cs: 853, damage: 95709, vision: 185 },
    });
  });

  it("leaves a team total unknown when one player lacks the number", () => {
    const [first, ...rest] = match().players;
    const partial = {
      ...match(),
      players: [{ ...first, stats: undefined }, ...rest],
    };
    const [blue] = teamGroups(partial);
    expect(blue.totals.gold).toBeNull();
    expect(blue.totals.damage).toBeNull();
  });

  it("takes the highest value in the Match as the scale of each meter", () => {
    expect(statMaxima(match())).toEqual({
      gold: 14742,
      cs: 268,
      damage: 28700,
      vision: 84,
    });
    expect(statMaxima({ ...match(), players: [] })).toEqual({
      gold: null,
      cs: null,
      damage: null,
      vision: null,
    });
  });

  it("computes the KDA ratio, counting a deathless game as one death", () => {
    expect(kdaRatio(player("HAShinichi#9193"))).toBeCloseTo(1.2);
    expect(kdaRatio(player("penaldo#haild"))).toBe(12);
    expect(kdaRatio({ kills: 3, deaths: null, assists: 1 })).toBeNull();
  });

  it("marks the MVP and the ACE", () => {
    expect(awardOf(match(), player("DOI LA BE KHO#9268").id)).toBe("MVP");
    expect(awardOf(match(), player("HAShinichi#9193").id)).toBe("ACE");
    expect(awardOf(match(), player("penaldo#haild").id)).toBeNull();
  });
});
