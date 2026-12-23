import type { RuneCatalog } from "@/lib/riot-assets";
import type { MatchPlayerLoadout } from "./types";

/** The ledger lists four primary picks (keystone first), then the secondary picks. */
const PRIMARY_PICKS = 4;
const SHARD_LABELS = ["Tấn công", "Linh hoạt", "Phòng thủ"];

export interface RuneChoice {
  id: number;
  name: string;
  src?: string;
  selected: boolean;
}

export interface RunePath {
  name: string;
  src?: string;
  rows: RuneChoice[][];
}

export interface RunePage {
  primary: RunePath | null;
  secondary: RunePath | null;
  shards: Array<{ label: string; options: RuneChoice[] }>;
}

function choices(ids: number[], picked: Set<number>, catalog: RuneCatalog): RuneChoice[] {
  return ids.flatMap((id) => {
    const icon = catalog.icons[id];
    return icon ? [{ id, ...icon, selected: picked.has(id) }] : [];
  });
}

function buildPath(
  pathId: number | null,
  picks: number[],
  catalog: RuneCatalog,
  { skipKeystones }: { skipKeystones: boolean },
): RunePath | null {
  if (!picks.length) return null;
  const id =
    pathId ??
    Object.keys(catalog.paths).find((key) => catalog.paths[key].flat().includes(picks[0]));
  if (id == null) return null;
  const rows = (catalog.paths[id] ?? []).slice(skipKeystones ? 1 : 0);
  // A rune missing from the path table is still shown, in a row of its own.
  const known = new Set(rows.flat());
  const extras = picks.filter((pick) => !known.has(pick));
  const picked = new Set(picks);
  return {
    name: catalog.icons[id]?.name ?? "",
    src: catalog.icons[id]?.src,
    rows: [...rows, ...(extras.length ? [extras] : [])].map((row) =>
      choices(row, picked, catalog),
    ),
  };
}

export function buildRunePage(
  loadout: MatchPlayerLoadout | undefined,
  catalog: RuneCatalog,
): RunePage | null {
  if (!loadout?.runes.length) return null;
  const picks = loadout.runes.map((rune) => rune.id);
  const shards = SHARD_LABELS.flatMap((label, index) => {
    const id = loadout.shards?.[index];
    if (!id) return [];
    const ids = [...new Set([...(catalog.shardRows[index] ?? []), id])];
    return [{ label, options: choices(ids, new Set([id]), catalog) }];
  });
  return {
    primary: buildPath(loadout.primaryPath, picks.slice(0, PRIMARY_PICKS), catalog, {
      skipKeystones: false,
    }),
    secondary: buildPath(loadout.secondaryPath, picks.slice(PRIMARY_PICKS), catalog, {
      skipKeystones: true,
    }),
    shards,
  };
}
