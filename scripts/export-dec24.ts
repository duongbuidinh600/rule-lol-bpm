// Restore the two already published, closed matches to the downloadable ledger.
// Use only public match fields, never the database's account keys or admin metadata.
import { createCliSupabaseStore } from "../src/lib/cli/env";
import { runLedgerExport } from "../src/lib/cli/export-ledger";
import { renderClosedEntry, renderEntry, type EntryPlayer, type LedgerEntry } from "../src/lib/domain/ledger/render";
import type { EquipmentRef, Match } from "../src/lib/domain/types";
import catalog from "../src/lib/riot-assets/equipment-files.json";

function assetId(group: "items" | "spells", asset: EquipmentRef): number {
  const file = asset.src?.split("/").pop();
  const id = Object.entries(catalog[group]).find(([, [name, image]]) =>
    asset.name === name && image === file)?.[0] ?? asset.name.match(/#(\d+)$/)?.[1] ?? file?.match(/^(\d+)\.png$/)?.[1];
  if (!id) throw new Error("Unknown equipment in ledger");
  return Number(id);
}

export function entryOf(m: Match): string {
  const players = m.players.map(p => {
    const gear = p.loadout!;
    const u = p.utility!;
    return {
      ...p, ...p.scoreParts, ...p.stats, ...gear, ...u, ref: p.id,
      won: p.team === m.winner, crowdControl: u.cc, secondsDead: u.dead, epicTakedowns: u.epic,
      items: gear.items.map(i => assetId("items", i)),
      roleItem: gear.roleItem ? assetId("items", gear.roleItem) : 0,
      spells: gear.spells.map(i => assetId("spells", i)),
      runes: gear.runes.map(r => r.id), shards: gear.shards ?? [],
    } as unknown as EntryPlayer;
  });
  const award = (id?: string) => players.find(p => p.ref === id)!.name;
  const block = renderEntry({
    id: m.id, date: m.date, gameVersion: m.version, gameLengthMs: m.duration! * 1000,
    players, objectives: m.objectives as LedgerEntry["objectives"],
    mvp: award(m.mvp), ace: award(m.ace), notes: ["Theo dữ liệu trận đã chốt."],
  }).replace(/^\*\*Phiên bản luật\*\* — .*$/m, () => "**Phiên bản luật** — " + m.scoringRule);
  return m.sessionStandings ? renderClosedEntry(block, m.standings) : block;
}

async function restore() {
  const store = createCliSupabaseStore();
  const matches = await store.listMatchesByDate("2026-12-24");
  if (matches.map(m => m.id).join() !== "VN2-1681748586,VN2-1681774590" || !matches[1].sessionStandings) return;
  const entries = matches.map(m => ({ matchId: m.id, entry: entryOf(m) }));
  await runLedgerExport({ store: { listLedgerEntries: async () => entries } });
}

if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_COMMIT_REF === "main") {
  restore().catch(() => { console.error("Could not restore the closed December session"); process.exitCode = 1; });
}
