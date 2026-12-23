import type { Match } from "../types";

/**
 * Deterministic FNV-1a Source Fingerprint tying authored Session Reviews
 * to the exact underlying Match stats and loadouts.
 * Kept 100% verbatim in field order and serialization to legacy analysis.js.
 */
export function sourceFingerprint(match: Match): string {
  const source = JSON.stringify([
    match.id,
    match.date,
    match.version,
    match.winner,
    match.duration,
    match.kills?.blue,
    match.kills?.red,
    match.scoringRule,
    (match.players ?? [])
      .map((p) => [
        p.id,
        p.name,
        p.team,
        p.role,
        p.champion,
        p.kills,
        p.deaths,
        p.assists,
        p.opponent,
        p.grade,
        p.delta,
        p.stats?.gold,
        p.stats?.cs,
        p.stats?.damage,
        p.stats?.vision,
        p.loadout?.items?.map((item) => [item.name, item.src]),
        p.loadout?.roleItem
          ? [p.loadout.roleItem.name, p.loadout.roleItem.src]
          : null,
      ])
      .sort((a, b) =>
        String(a[0]) < String(b[0])
          ? -1
          : String(a[0]) > String(b[0])
            ? 1
            : 0,
      ),
  ]);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) {
    hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
