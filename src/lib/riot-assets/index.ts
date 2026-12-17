import championCatalogJson from "./champion-files.json";
import equipmentCatalogJson from "./equipment-files.json";

export type EquipmentGroup = "items" | "spells" | "runes";

export interface ChampionCatalog {
  patch: string;
  files: Record<string, string>;
}

export interface EquipmentCatalog {
  items: Record<string, [string, string]>;
  spells: Record<string, [string, string]>;
  runes: Record<string, [string, string]>;
  runePaths: Record<string, number[][]>;
  runeShardRows: number[][];
}

export interface AssetRef {
  name: string;
  src?: string;
}

export interface RuneCatalog {
  paths: Record<string, number[][]>;
  shardRows: number[][];
  icons: Record<string, AssetRef>;
}

const DDRAGON_BASE = "https://ddragon.leagueoflegends.com/cdn";

export const championCatalog = championCatalogJson as ChampionCatalog;
export const equipmentCatalog = equipmentCatalogJson as unknown as EquipmentCatalog;

const championFiles = new Map<string, string>(Object.entries(championCatalog.files));

const EQUIPMENT_KIND_LABELS: Record<EquipmentGroup, string> = {
  items: "Trang bị",
  spells: "Phép",
  runes: "Ngọc",
};

export function headerKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function championKey(value: string): string {
  return headerKey(value).replace(/_/g, "");
}

export function derivePatch(version?: string | null): string {
  const matchPatch = version?.match(/^\d+\.\d+/)?.[0];
  return matchPatch ? `${matchPatch}.1` : championCatalog.patch;
}

export function championPortraitUrl(
  champion: string,
  patch: string = championCatalog.patch,
): string {
  if (!champion) return "";
  const filename =
    championFiles.get(championKey(champion)) ??
    `${champion.replace(/[^A-Za-z0-9]/g, "")}.png`;
  return `${DDRAGON_BASE}/${patch}/img/champion/${filename}`;
}

export function equipmentAsset(
  group: EquipmentGroup,
  id: number | string,
  patch: string = championCatalog.patch,
): AssetRef {
  const key = String(id);
  const kind = EQUIPMENT_KIND_LABELS[group];
  const entry = equipmentCatalog[group][key];
  const [name, image] = entry ?? [
    `${kind} #${key}`,
    group === "items" ? `${key}.png` : "",
  ];
  if (!image) return { name };
  if (group === "runes") {
    return { name, src: `${DDRAGON_BASE}/img/${image}` };
  }
  const folder = group === "items" ? "item" : "spell";
  return { name, src: `${DDRAGON_BASE}/${patch}/img/${folder}/${image}` };
}

let cachedRuneCatalog: RuneCatalog | null = null;

export function getRuneCatalog(): RuneCatalog {
  if (cachedRuneCatalog) return cachedRuneCatalog;
  const icons: Record<string, AssetRef> = {};
  for (const id of Object.keys(equipmentCatalog.runes)) {
    icons[id] = equipmentAsset("runes", id, championCatalog.patch);
  }
  cachedRuneCatalog = {
    paths: equipmentCatalog.runePaths ?? {},
    shardRows: equipmentCatalog.runeShardRows ?? [],
    icons,
  };
  return cachedRuneCatalog;
}

export function getItemDataUrl(patch: string = championCatalog.patch): {
  patch: string;
  url: string;
} {
  return {
    patch,
    url: `${DDRAGON_BASE}/${patch}/data/vi_VN/item.json`,
  };
}
