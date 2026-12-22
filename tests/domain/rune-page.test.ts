import { describe, expect, it } from "vitest";
import { buildRunePage, type RunePage } from "@/lib/domain/rune-page";
import { getRuneCatalog } from "@/lib/riot-assets";
import { ledgerMatches } from "./real-ledger";

const loadout = ledgerMatches()
  .find((m) => m.id === "VN2-1673122202")!
  .players.find((p) => p.name === "HAShinichi#9193")!.loadout!;
const catalog = getRuneCatalog();

const chosen = (rows: RunePage["shards"][number]["options"][]) =>
  rows.map((row) => row.filter((rune) => rune.selected).map((rune) => rune.name));

describe("Rune page", () => {
  const page = buildRunePage(loadout, catalog)!;

  it("shows every row of the primary path with the picked rune marked", () => {
    expect(page.primary).toMatchObject({ name: "Chuẩn Xác" });
    expect(page.primary!.rows.map((row) => row.length)).toEqual([4, 3, 3, 3]);
    expect(chosen(page.primary!.rows)).toEqual([
      ["Chinh Phục"],
      ["Đắc Thắng"],
      ["Huyền Thoại: Gia Tốc"],
      ["Chốt Chặn Cuối Cùng"],
    ]);
  });

  it("skips the keystone row of the secondary path", () => {
    expect(page.secondary).toMatchObject({ name: "Kiên Định" });
    expect(page.secondary!.rows).toHaveLength(3);
    expect(chosen(page.secondary!.rows)).toEqual([[], ["Giáp Cốt"], ["Tiếp Sức"]]);
  });

  it("lists the three stat shard slots with the picked shard marked", () => {
    expect(page.shards.map((slot) => slot.label)).toEqual([
      "Tấn công",
      "Linh hoạt",
      "Phòng thủ",
    ]);
    expect(chosen(page.shards.map((slot) => slot.options))).toEqual([
      ["Sức Mạnh Thích Ứng"],
      ["Sức Mạnh Thích Ứng"],
      ["Máu Tăng Tiến"],
    ]);
  });

  it("finds the path from the picks when the ledger did not record it", () => {
    const inferred = buildRunePage(
      { ...loadout, primaryPath: null, secondaryPath: null, shards: undefined },
      catalog,
    )!;
    expect(inferred.primary?.name).toBe("Chuẩn Xác");
    expect(inferred.secondary?.name).toBe("Kiên Định");
    expect(inferred.shards).toEqual([]);
  });

  it("is absent without recorded runes", () => {
    expect(buildRunePage({ ...loadout, runes: [] }, catalog)).toBeNull();
    expect(buildRunePage(undefined, catalog)).toBeNull();
  });
});
