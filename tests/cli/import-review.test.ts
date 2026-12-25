import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { parseReviewImportArgs, runReviewImport } from "@/lib/cli/import-review";
import { assertFitsSession } from "@/lib/cli/review-file";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { SessionReview } from "@/lib/domain/types";

const LEDGER = path.resolve("tests/fixtures/ledger-2026-12-17.md");
const DATE = "2026-12-17";

type ReviewFile = Omit<SessionReview, "reviewedMatches" | "itemSource">;

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "review-"));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

async function authoredReview(date = DATE): Promise<ReviewFile> {
  const legacy = JSON.parse(
    await readFile("tests/fixtures/legacy-reviews.json", "utf8"),
  ) as Record<string, SessionReview>;
  const { reviewedMatches, itemSource, ...file } = legacy[date];
  return file;
}

async function write(file: unknown, name = `${DATE}.json`): Promise<string> {
  const target = path.join(folder, name);
  await writeFile(target, JSON.stringify(file));
  return target;
}

const ledgerMatches = async () =>
  parseLedgerMarkdown(await readFile(LEDGER, "utf8")).matches;

const dryRun = (filePath: string) =>
  runReviewImport({ filePath, ledgerPath: LEDGER, dryRun: true });

describe("import-review", () => {
  it("fills in the Source Fingerprints of all Matches of the date, without a database", async () => {
    const summary = await dryRun(await write(await authoredReview()));

    expect(summary.review.reviewedMatches).toEqual({
      "VN2-1675163109": "b7f2026f",
      "VN2-1675188370": "bfb32f2d",
    });
    // No build review on this date.
    expect(summary.review.itemSource).toBeUndefined();
  });

  it("fills in the item source when the file holds a build review", async () => {
    const file = await authoredReview("2026-12-15");

    const summary = await dryRun(await write(file, "2026-12-15.json"));

    expect(summary.review.itemSource?.patch).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("stores the review on the real run", async () => {
    const store = new MemoryStore({ matches: await ledgerMatches() });
    const filePath = await write(await authoredReview());

    const summary = await runReviewImport({ filePath, ledgerPath: LEDGER, store });

    expect(await store.getSessionReview(DATE)).toEqual(summary.review);
  });

  it("stops when the stored Matches differ from the ledger", async () => {
    const [first, ...rest] = (await ledgerMatches()).reverse();
    const store = new MemoryStore({
      matches: [{ ...first, duration: 1 }, ...rest].reverse(),
    });
    const filePath = await write(await authoredReview());

    await expect(
      runReviewImport({ filePath, ledgerPath: LEDGER, store }),
    ).rejects.toThrow(/import-history/);
    expect(await store.getSessionReview(DATE)).toBeNull();
  });

  it("refuses a date without Matches", async () => {
    const file = { ...(await authoredReview()), date: "2026-12-24" };

    await expect(dryRun(await write(file, "2026-12-24.json"))).rejects.toThrow(
      /2026-12-24.*no Match/,
    );
  });

  it("names every problem at once", async () => {
    const file = await authoredReview();
    const [ref] = Object.keys(file.players);
    const author = file.players[ref];
    const [matchId] = Object.keys(author.matches);
    const broken = {
      ...file,
      players: {
        ...file.players,
        [ref]: {
          ...author,
          title: "  ",
          matches: { ...author.matches, "VN2-0000": author.matches[matchId] },
        },
        "Nobody#000": author,
      },
    };

    const failure = dryRun(await write(broken));

    await expect(failure).rejects.toThrow(/title/);
    await expect(failure).rejects.toThrow(/VN2-0000/);
    await expect(failure).rejects.toThrow(/Nobody#000/);
  });

  it("refuses a Match the participant did not play, and one that was played but not reviewed", async () => {
    const file = await authoredReview();
    const [sat, unwritten] = Object.keys(file.players);
    // Nobody sat out a real Match, so take `sat` out of the second one.
    const [first, second] = (await ledgerMatches()).filter((m) => m.date === DATE);
    const matches = [
      first,
      { ...second, players: second.players.filter((p) => p.id !== sat) },
    ];
    const players = {
      ...file.players,
      [unwritten]: {
        ...file.players[unwritten],
        matches: { [first.id]: file.players[unwritten].matches[first.id] },
      },
    };
    const check = () => assertFitsSession({ ...file, players }, matches);

    expect(check).toThrow(new RegExp(`${sat}: did not play ${second.id}`));
    expect(check).toThrow(new RegExp(`${unwritten}: no review of ${second.id}`));
  });

  it("refuses fields the command fills in, and a file name that is not the date", async () => {
    const file = await authoredReview();

    await expect(
      dryRun(await write({ ...file, reviewedMatches: {} })),
    ).rejects.toThrow(/reviewedMatches/);
    await expect(dryRun(await write(file, "2026-12-15.json"))).rejects.toThrow(
      /2026-12-17\.json/,
    );
  });

  it("only lists participants without a review", async () => {
    const file = await authoredReview();
    const [ref, ...others] = Object.keys(file.players);
    const players = Object.fromEntries(others.map((key) => [key, file.players[key]]));

    const summary = await dryRun(await write({ ...file, players }));

    expect(summary.unreviewed).toContain(ref);
  });

  it("takes exactly one file per run", () => {
    expect(parseReviewImportArgs(["a.json", "--dry-run"])).toEqual({
      filePath: "a.json",
      dryRun: true,
    });
    expect(() => parseReviewImportArgs(["a.json", "b.json"])).toThrow(/one file/);
    expect(() => parseReviewImportArgs(["--dry-run"])).toThrow(/one file/);
    expect(() => parseReviewImportArgs(["a.json", "--dryrun"])).toThrow(/--dryrun/);
  });
});

describe("the authored files in session-reviews/", () => {
  it("has one for each of the three Sessions reviewed on the old site", async () => {
    expect((await readdir("session-reviews")).sort()).toEqual(
      expect.arrayContaining([
        "2026-12-10.json",
        "2026-12-15.json",
        "2026-12-17.json",
      ]),
    );
  });

  it("all pass the dry run against the ledger", async () => {
    const files = await readdir("session-reviews");
    for (const file of files) {
      await expect(
        runReviewImport({ filePath: path.join("session-reviews", file), dryRun: true }),
        file,
      ).resolves.toBeDefined();
    }
  });
});
