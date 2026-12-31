import { describe, expect, it } from "vitest";
import {
  assignmentRequest,
  draftOf,
  editRequest,
  officialRanksByMember,
  officialScoresByMember,
  rebaseDraft,
} from "@/components/members/member-directory-model";
import type { Match, Roster } from "@/lib/domain/types";
import legacyHistory from "../fixtures/legacy-history.json";
import legacyPlayers from "../fixtures/legacy-players.json";

const ROSTER = legacyPlayers as unknown as Roster;
const STANDINGS = [...(legacyHistory as unknown as Match[])]
  .reverse()
  .find((match) => match.standings.length > 0)!.standings;

describe("officialRanksByMember", () => {
  it("gives each ranked Member the rank on the latest Leaderboard, and no one else", () => {
    const ranks = officialRanksByMember(STANDINGS, ROSTER.members);

    // Both also carry an Estimated Rank, which no longer counts.
    expect(ranks["manual-vdungx-4648"]).toBe(9);
    expect(ranks["manual-nguyen-dinh-vuong-mr-ryze-0505"]).toBe(8);
    expect(Object.keys(ranks)).toHaveLength(12);
    // Chức has only an Estimated Rank.
    expect(ranks["551da0c5-8dc9-5abb-8d86-6f8fecd8a7db"]).toBeUndefined();
  });
});

describe("officialScoresByMember", () => {
  it("gives a score to exactly the Members who have a rank", () => {
    const scores = officialScoresByMember(STANDINGS, ROSTER.members);

    expect(Object.keys(scores).sort()).toEqual(
      Object.keys(officialRanksByMember(STANDINGS, ROSTER.members)).sort(),
    );
    expect(Object.values(scores).every(Number.isFinite)).toBe(true);
  });
});

describe("editRequest", () => {
  const draft = {
    tag: "cm",
    accounts: "  Tiên kiếm Yone#VN22 \n\nGoz x KhµËŁY#9999\n",
    estimatedRank: "7",
  };
  const saved = {
    id: "m1",
    revision: 27,
    tag: "cm",
    accounts: ["Tiên kiếm Yone#VN22", "Goz x KhµËŁY#9999"],
  };

  it("reads one Riot ID per line and sends the Estimated Rank as a number", () => {
    expect(editRequest("m1", 27, draft, false)).toEqual({
      ok: true,
      input: { ...saved, estimatedRank: 7 },
    });
  });

  it("clears the Estimated Rank when the field is empty", () => {
    expect(editRequest("m1", 27, { ...draft, estimatedRank: " " }, false)).toEqual({
      ok: true,
      input: { ...saved, estimatedRank: null },
    });
  });

  it("leaves the Estimated Rank out for a Member with an Official Rank", () => {
    const request = editRequest("m1", 27, draft, true);

    expect(request).toStrictEqual({ ok: true, input: saved });
  });

  it.each(["abc", "7,5", "-3"])(
    "refuses %s as an Estimated Rank instead of clearing the stored one",
    (estimatedRank) => {
      expect(editRequest("m1", 27, { ...draft, estimatedRank }, false)).toEqual({
        ok: false,
        error: "Hạng dự kiến phải là số nguyên dương.",
      });
    },
  );
});

describe("rebaseDraft", () => {
  const minh = ROSTER.members.find((member) => member.name === "MinhNC")!;

  it("keeps what the Admin changed and takes the latest value of everything else", () => {
    const base = draftOf(minh);
    const typed = { ...base, tag: "cm" };
    const latest = draftOf({
      ...minh,
      tag: "taken-by-other-admin",
      accounts: [...minh.accounts, "New#vn2"],
      estimatedRank: 4,
    });

    expect(rebaseDraft(typed, base, latest)).toEqual({
      tag: "cm",
      accounts: "Tiên kiếm Yone#VN22\nGoz x KhµËŁY#9999\nNew#vn2",
      estimatedRank: "4",
    });
  });
});

describe("assignmentRequest", () => {
  it("adds the Riot ID after the linked ones and leaves the Estimated Rank alone", () => {
    const chuc = ROSTER.members.find((member) => member.name === "Chức")!;

    expect(assignmentRequest(chuc, "Smurf#vn2", 27)).toStrictEqual({
      id: chuc.id,
      revision: 27,
      tag: "",
      accounts: ["chucneee#chucc", "Smurf#vn2"],
    });
  });
});
