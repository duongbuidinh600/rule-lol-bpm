// One-time production import of the two approved corrections. No new API.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createCliSupabaseStore } from "../src/lib/cli/env";
import { prepareHistoryImport } from "../src/lib/cli/import-history";
import { runReviewImport } from "../src/lib/cli/import-review";
import { sourceFingerprint } from "../src/lib/domain/analysis/fingerprint";
import type { Store } from "../src/lib/ports/store";

const prior = ["ee6cf9b3", "e7e09304", "f6c8ed2d", "31acfa26"];
const corrected = ["39ec05d5", "433ed125", "03f8f718", "7c9cc62e"];
const filePath = "session-reviews/2026-12-24.json";
const ledgerPath = "lich-su-bang-xep-hang-lol.md";

export async function sync(store: Store) {
  const { matches, warnings } = prepareHistoryImport(readFileSync(ledgerPath, "utf8"));
  assert.deepEqual(warnings, []);
  assert.deepEqual(matches.slice(6).map(sourceFingerprint), corrected);
  const { unreviewed } = await runReviewImport({ filePath, dryRun: true });
  assert.deepEqual(unreviewed, []);
  const live = await store.listMatches();
  assert.deepEqual(live.map(m => m.id), matches.map(m => m.id));
  const actual = live.slice(6).map(sourceFingerprint);
  if (actual.join() !== corrected.join()) {
    assert.deepEqual(actual, prior);
    assert.deepEqual(live[7].standings.map(s => s.score), [5.57,5.5,5.11,4.77,4.71,3.18,1.25,0.2,-0.58,-0.77,-0.82,-8.09]);
    assert.deepEqual(live[9].standings.map(s => s.score), [8.98,8.15,4.22,4.01,3.67,3.18,2.23,1.71,0.4,0.2,-1.83,-2.32,-8.09]);
    const next = live.map((m, index) => {
      if (index < 6) return m;
      const updated = matches[index];
      const players = m.players.map(p => {
        const row = updated.players.find(q => q.id === p.id)!;
        assert.equal(p.grade, row.grade);
        return { ...p, matchup: row.matchup, delta: row.delta, scoreParts: row.scoreParts };
      });
      assert.equal(m.standings.length, updated.standings.length);
      const standings = updated.standings.map(row => {
        const previous = m.standings.find(s => s.id === row.id)!;
        assert.equal(previous.games, row.games);
        return { ...previous, attendance: row.attendance, rank: row.rank, rankBefore: row.rankBefore,
          score: row.score, scoreBefore: row.scoreBefore, delta: row.delta };
      });
      return { ...m, scoringRule: updated.scoringRule, players, standings };
    });
    assert.deepEqual(next.slice(6).map(sourceFingerprint), corrected);
    assert.deepEqual(await store.listLedgerEntries(), []);
    await store.replaceMatches(next, { allowRemoval: false });
  }
  await runReviewImport({ filePath, store });
  const after = await store.listMatches();
  assert.deepEqual(after.slice(6).map(sourceFingerprint), corrected);
  for (const index of [7, 9]) {
    const results = (m: typeof after[number]) => m.standings.map(
      s => [s.id, s.rank, s.rankBefore, s.score, s.scoreBefore, s.attendance],
    );
    assert.deepEqual(results(after[index]), results(matches[index]));
  }
}

if (process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_COMMIT_REF === "main") {
  sync(createCliSupabaseStore()).catch(() => {
    console.error("December history sync failed verification");
    process.exitCode = 1;
  });
}
