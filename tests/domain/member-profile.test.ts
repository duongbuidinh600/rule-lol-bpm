import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildMemberProfile,
  buildMemberProfiles,
} from "@/lib/domain/member-profile";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

let history: Match[];
let roster: Roster;
let reviews: Record<string, SessionReview>;

beforeAll(async () => {
  const [historyRaw, playersRaw, reviewsRaw] = await Promise.all([
    readFile(path.join(FIXTURES_DIR, "legacy-history.json"), "utf8"),
    readFile(path.join(FIXTURES_DIR, "legacy-players.json"), "utf8"),
    readFile(path.join(FIXTURES_DIR, "legacy-reviews.json"), "utf8"),
  ]);
  history = JSON.parse(historyRaw) as Match[];
  roster = JSON.parse(playersRaw) as Roster;
  reviews = JSON.parse(reviewsRaw) as Record<string, SessionReview>;
});

describe("Member Profile aggregator (internal BPM LoL performance dossier)", () => {
  it("builds detailed internal profile including standing, role/champion aggregates, recent matches, and verified latest Session Review", () => {
    const standings = history.at(-1)!.standings;
    const duong = roster.members.find((m) => m.name === "Dương")!;

    const profile = buildMemberProfile(duong, {
      matches: history,
      roster: roster.members,
      standings,
      reviews,
      recentMatches: 2,
    });

    expect(profile.id).toBe(duong.id);
    expect(profile.officialRank).toBe(1);
    expect(profile.estimatedRank).toBeNull();
    expect(profile.score).toBe(8.67);
    expect(profile.leaderboardGames).toBe(6);
    expect(profile.games).toBe(6);
    expect(profile.wins + profile.losses).toBe(6);
    expect(profile.winRate).toBeGreaterThanOrEqual(0);
    expect(profile.winRate).toBeLessThanOrEqual(100);
    expect(profile.recentForm).toHaveLength(6);
    expect(profile.recentMatches).toHaveLength(2);
    // Newest first
    expect(profile.recentMatches[0].matchId).toBe("VN2-1675188370");
    expect(profile.recentMatches[1].matchId).toBe("VN2-1675163109");
    expect(profile.roleStats.length).toBeGreaterThan(0);
    expect(profile.championStats.length).toBeGreaterThan(0);
    expect(profile.latestSessionReview?.date).toBe("2026-12-17");
    expect(profile.latestSessionReview?.summary).toBeTruthy();

    // NEVER exposes external Riot solo-queue rank fields
    const serialized = JSON.stringify(profile).toLowerCase();
    expect(serialized).not.toContain("soloqueue");
    expect(serialized).not.toContain("tier");
    expect(serialized).not.toContain("division");
    expect(serialized).not.toContain("leaguepoints");
  });

  it("merges multi-account matches and handles unplayed Members with Estimated Rank", () => {
    const standings = history.at(-1)!.standings;
    const minh = roster.members.find((m) => m.name === "MinhNC")!;
    const chuc = roster.members.find((m) => m.name === "Chức")!;

    const [minhProfile, chucProfile] = buildMemberProfiles([minh, chuc], {
      matches: history,
      roster: roster.members,
      standings,
      reviews,
    });

    expect(minhProfile.officialRank).toBe(12);
    expect(minhProfile.score).toBe(-7.25);
    expect(minhProfile.games).toBe(6);
    expect(minhProfile.recentMatches).toHaveLength(6);
    expect(minhProfile.latestSessionReview?.date).toBe("2026-12-17");

    expect(chucProfile.officialRank).toBeNull();
    expect(chucProfile.estimatedRank).toBe(9);
    expect(chucProfile.score).toBeNull();
    expect(chucProfile.games).toBe(0);
    expect(chucProfile.winRate).toBeNull();
    expect(chucProfile.recentMatches).toEqual([]);
    expect(chucProfile.latestSessionReview).toBeNull();
  });

  it("skips stale Session Reviews whose Source Fingerprint no longer matches and falls back to earlier verified review", () => {
    const standings = history.at(-1)!.standings;
    const duong = roster.members.find((m) => m.name === "Dương")!;
    const tampered = structuredClone(history);
    // Tamper 2026-12-17 match 2 stats so 2026-12-17 session review invalidates
    tampered[5].players[0].stats!.damage = 1;

    const profile = buildMemberProfile(duong, {
      matches: tampered,
      roster: roster.members,
      standings,
      reviews,
    });
    expect(profile.latestSessionReview?.date).toBe("2026-12-15");
  });

  it("counts a Match for one Member only after its Riot ID moved to another", () => {
    // What the site holds between the edit and the next import: the stored playerId is
    // still the old owner's, while the Riot ID is already linked to the new one.
    const [duong, chuc] = ["Dương", "Chức"].map(
      (name) => roster.members.find((m) => m.name === name)!,
    );
    const matches = history.map((match) => ({
      ...match,
      players: match.players.map((player) =>
        player.id === duong.accounts[0] ? { ...player, playerId: duong.id } : player,
      ),
    }));
    const members = roster.members.map((m) =>
      m === duong
        ? { ...m, accounts: [] }
        : m === chuc
          ? { ...m, accounts: duong.accounts }
          : m,
    );
    const asked = members.filter((m) => m.id === duong.id || m.id === chuc.id);

    const profiles = buildMemberProfiles(asked, { matches, roster: members });
    const games = Object.fromEntries(profiles.map((p) => [p.name, p.games]));

    expect(games).toEqual({ Dương: 6, Chức: 0 });
  });
});
