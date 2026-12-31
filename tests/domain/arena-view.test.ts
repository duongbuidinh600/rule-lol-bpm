import { describe, expect, it } from "vitest";
import { lanePairs, splitPodium, versusShare } from "@/lib/domain/arena-view";
import type { Match, MatchPlayer } from "@/lib/domain/types";

const player = (id: string, team: "blue" | "red", role: string) =>
  ({ id, team, role }) as MatchPlayer;
const match = (players: MatchPlayer[]) =>
  ({ players, winner: "blue", kills: { blue: 0, red: 0 } }) as unknown as Match;
const ids = (pairs: ReturnType<typeof lanePairs>) =>
  pairs.map((pair) => [pair.role, pair.blue?.id, pair.red?.id]);

describe("splitPodium", () => {
  it("takes the first three", () => {
    expect(splitPodium([1, 2, 3, 4])).toEqual({ podium: [1, 2, 3], rest: [4] });
  });
  it("draws no podium for fewer than three", () => {
    expect(splitPodium([1, 2])).toEqual({ podium: [], rest: [1, 2] });
  });
});

describe("lanePairs", () => {
  it("faces the same role, Top first", () => {
    const pairs = lanePairs(match([
      player("b-mid", "blue", "Mid"), player("r-top", "red", "Top"),
      player("b-top", "blue", "Top"), player("r-mid", "red", "Mid"),
    ]));
    expect(ids(pairs)).toEqual([["Top", "b-top", "r-top"], ["Mid", "b-mid", "r-mid"]]);
  });

  it("loses nobody when roles repeat, are missing, or teams are uneven", () => {
    const pairs = lanePairs(match([
      player("a", "blue", "Top"), player("b", "blue", "Top"), player("c", "blue", ""),
      player("d", "red", "Top"),
    ]));
    expect(ids(pairs)).toEqual([["Top", "a", "d"], ["Top", "b", undefined], ["", "c", undefined]]);
  });
});

describe("versusShare", () => {
  it("splits the bar by value", () => {
    expect(versusShare(1, 3)).toEqual({ blue: 25, red: 75 });
  });
  it("draws nothing when both are zero or unknown", () => {
    expect(versusShare(0, 0)).toEqual({ blue: 0, red: 0 });
    expect(versusShare(null, undefined)).toEqual({ blue: 0, red: 0 });
    expect(versusShare(5, null)).toEqual({ blue: 0, red: 0 });
  });
});
