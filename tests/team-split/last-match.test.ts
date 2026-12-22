import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { lastMatchMemberIds } from "@/components/team-split/last-match";
import type { Match, Roster } from "@/lib/domain/types";

let history: Match[];
let roster: Roster;

beforeAll(async () => {
  const load = async (name: string) =>
    JSON.parse(
      await readFile(path.join(process.cwd(), "tests/fixtures", name), "utf8"),
    );
  history = await load("legacy-history.json");
  roster = await load("legacy-players.json");
});

describe("lastMatchMemberIds", () => {
  it("resolves the ten players of a recorded Match to active Members", () => {
    const ids = lastMatchMemberIds(history.at(-1), roster.members)!;

    expect(new Set(ids).size).toBe(10);
    const active = new Set(
      roster.members.filter((m) => !m.archived).map((m) => m.id),
    );
    expect(ids.every((id) => active.has(id))).toBe(true);
  });

  it("offers nothing when one of them is archived since", () => {
    const [first] = lastMatchMemberIds(history.at(-1), roster.members)!;
    const members = roster.members.map((m) =>
      m.id === first ? { ...m, archived: true } : m,
    );

    expect(lastMatchMemberIds(history.at(-1), members)).toBeNull();
  });

  it("offers nothing before any Match is recorded", () => {
    expect(lastMatchMemberIds(undefined, roster.members)).toBeNull();
  });
});
