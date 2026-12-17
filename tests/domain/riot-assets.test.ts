import { describe, expect, it } from "vitest";
import {
  championPortraitUrl,
  derivePatch,
  equipmentAsset,
  getItemDataUrl,
  getRuneCatalog,
} from "@/lib/riot-assets";

describe("Riot Data Dragon asset catalog", () => {
  it("derives Data Dragon patch from full game version or falls back to catalog patch", () => {
    expect(derivePatch("16.24.846.9498")).toBe("16.24.1");
    expect(derivePatch("15.9.100.1")).toBe("15.9.1");
    expect(derivePatch("")).toBe("16.24.1");
    expect(derivePatch(null)).toBe("16.24.1");
  });

  it("resolves champion CDN portrait URLs including aliases and fallbacks", () => {
    expect(championPortraitUrl("Wukong", "16.24.1")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/MonkeyKing.png",
    );
    expect(championPortraitUrl("Cho'Gath", "16.24.1")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Chogath.png",
    );
    expect(championPortraitUrl("Renata Glasc", "16.24.1")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/Renata.png",
    );
    expect(championPortraitUrl("Future Champ!", "16.24.1")).toBe(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/champion/FutureChamp.png",
    );
    expect(championPortraitUrl("", "16.24.1")).toBe("");
  });

  it("resolves item, spell, and rune CDN URLs (omitting patch for runes)", () => {
    expect(equipmentAsset("items", 2421, "16.24.1")).toEqual({
      name: "Giáp Tay Vỡ Nát",
      src: "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/item/2421.png",
    });
    expect(equipmentAsset("items", 2501, "16.24.1")).toEqual({
      name: "Trang bị #2501",
      src: "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/item/2501.png",
    });
    expect(equipmentAsset("spells", 4, "16.24.1")).toEqual({
      name: "Tốc Biến",
      src: "https://ddragon.leagueoflegends.com/cdn/16.24.1/img/spell/SummonerFlash.png",
    });
    expect(equipmentAsset("spells", 99999, "16.24.1")).toEqual({
      name: "Phép #99999",
    });
    expect(equipmentAsset("runes", 8010, "16.24.1")).toEqual({
      name: "Chinh Phục",
      src: "https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles/Precision/Conqueror/Conqueror.png",
    });
  });

  it("exposes rune paths, shard rows, CDN rune icons, and Vietnamese item data URL", () => {
    const runes = getRuneCatalog();
    expect(Object.keys(runes.paths).sort()).toEqual([
      "8000",
      "8100",
      "8200",
      "8300",
      "8400",
    ]);
    expect(runes.shardRows).toEqual([
      [5008, 5005, 5007],
      [5008, 5010, 5001],
      [5011, 5013, 5001],
    ]);
    expect(runes.icons["8005"]).toEqual({
      name: "Sẵn Sàng Tấn Công",
      src: "https://ddragon.leagueoflegends.com/cdn/img/perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png",
    });
    expect(getItemDataUrl("16.24.1")).toEqual({
      patch: "16.24.1",
      url: "https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json",
    });
  });
});
