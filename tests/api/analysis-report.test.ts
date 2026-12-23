import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/phan-tich/[date]/bao-cao/route";
import { MemoryStore } from "@/lib/adapters/memory-store";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";
import { resetServiceOverrides, setStoreOverride } from "@/lib/runtime/services";

const fixture = <T>(name: string): T =>
  JSON.parse(
    readFileSync(path.resolve(process.cwd(), "tests/fixtures", name), "utf8"),
  ) as T;

const games = fixture<Match[]>("legacy-history.json");
const roster = fixture<Roster>("legacy-players.json");
const reviews = fixture<Record<string, SessionReview>>("legacy-reviews.json");

async function useStore(matches: Match[] = games) {
  const store = new MemoryStore({ roster });
  await store.replaceMatches(structuredClone(matches));
  await store.upsertSessionReviews(Object.values(reviews));
  setStoreOverride(store);
  return store;
}

const download = (date: string) =>
  GET(new Request(`http://localhost:3000/phan-tich/${date}/bao-cao`), {
    params: Promise.resolve({ date }),
  });

afterEach(() => {
  resetServiceOverrides();
  vi.restoreAllMocks();
});

describe("Session analysis report download", () => {
  it("downloads the whole Session as a UTF-8 Markdown file", async () => {
    await useStore();
    const res = await download("2026-12-17");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="phan-tich-2026-12-17.md"',
    );
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await res.arrayBuffer(),
    );
    expect(text).toMatch(/^# Phân tích cá nhân · 17\/12\/2026\n/);
    expect(text).toContain("## Tổng quan buổi đấu");
    expect(text).toContain("## Dont Lie Me#vn2 · #hungnh");
    expect(text).toContain("Ưu tiên cuối BXH");
    expect(text).toContain(reviews["2026-12-17"].players["Dont Lie Me#vn2"].title);
  });

  it("leaves the overview out once a reviewed Match has changed", async () => {
    const changed = structuredClone(games);
    changed.find((game) => game.id === "VN2-1675163109")!.duration! += 1;
    await useStore(changed);

    const text = await (await download("2026-12-17")).text();
    expect(text).not.toContain("## Tổng quan buổi đấu");
    expect(text).toContain("## Cách đọc và giới hạn");
  });

  it("answers 404 for a date without Matches or a date that does not exist", async () => {
    const store = await useStore();
    const listMatches = vi.spyOn(store, "listMatchesByDate");

    expect((await download("2026-01-01")).status).toBe(404);
    expect((await download("2026-02-30")).status).toBe(404);
    expect((await download('x"; a=b')).status).toBe(404);
    // Postgres rejects a malformed date, so it never reaches the Store.
    expect(listMatches).toHaveBeenCalledTimes(1);
  });

  it("hides the details of a failed read", async () => {
    const store = await useStore();
    vi.spyOn(store, "listMatchesByDate").mockRejectedValue(
      new Error('relation "matches" does not exist'),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await download("2026-12-17");
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("relation");
  });
});
