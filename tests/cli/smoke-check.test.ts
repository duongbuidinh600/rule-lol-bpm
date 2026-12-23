import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { runHistoryImport } from "@/lib/cli/import-history";
import { runSeed } from "@/lib/cli/seed";
import { runSmokeCheck } from "@/lib/cli/smoke/run";
import { FakeProject, FakeStore } from "./smoke-project-fake";

const TABLES = [
  "roster_meta",
  "players",
  "player_accounts",
  "unassigned_accounts",
  "daily_lineups",
  "fund_entries",
  "matches",
  "match_players",
  "session_standings",
  "session_reviews",
];
const FUNCTIONS = [
  "update_player_profile",
  "upsert_daily_lineup",
  "append_fund_entry",
  "replace_match_history",
  "save_session_match",
  "remove_session_match",
];

async function smoke(project: FakeProject, cwd?: string) {
  const lines: string[] = [];
  const ok = await runSmokeCheck(project, {
    cwd,
    report: (line) => lines.push(line),
  });
  return {
    ok,
    lines,
    failed: lines.filter((line) => line.startsWith("FAIL")),
  };
}

describe("Smoke check: the public key and sign-up", () => {
  it("passes every check on a correctly set up project, one line each", async () => {
    const { ok, lines, failed } = await smoke(new FakeProject());

    expect(failed).toEqual([]);
    expect(ok).toBe(true);
    for (const table of TABLES) {
      expect(lines).toContain(
        `PASS  the public key is refused on table ${table} (read, insert, update, delete)`,
      );
    }
    for (const fn of FUNCTIONS) {
      expect(lines).toContain(`PASS  the public key is refused on function ${fn}`);
    }
    expect(lines).toContain("PASS  public sign-up is off");
  });

  it("runs every check when some fail, and counts an empty answer as not refused", async () => {
    const project = new FakeProject();
    project.signUpDisabled = false;
    project.anonAnswers.set("players read", null);
    project.anonAnswers.set("players delete", null);
    project.anonAnswers.set("append_fund_entry", {
      code: "P0001",
      message: "VALIDATION: Nhập lý do từ 1 đến 200 ký tự.",
    });

    const { ok, lines, failed } = await smoke(project);

    expect(ok).toBe(false);
    expect(failed).toEqual([
      expect.stringMatching(/sign-up is off.*Allow new users to sign up/),
      expect.stringMatching(/table players.*read was allowed; delete was allowed/),
      expect.stringMatching(/function append_fund_entry.*not refused: VALIDATION/),
    ]);
    expect(lines).toContain(
      "PASS  the public key is refused on table session_reviews (read, insert, update, delete)",
    );
    expect(lines).toContain(
      "PASS  the public key is refused on function replace_match_history",
    );
  });
});

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";

/** A project on which an Admin already ran the seed and the history import. */
async function seededProject(): Promise<FakeProject> {
  const project = new FakeProject();
  await runSeed({ store: project.store });
  await runHistoryImport({ store: project.store });
  return project;
}

/** Everything a project holds, to show that a run left it alone. */
async function contents({ store }: FakeProject) {
  const lineups = await Promise.all(
    [...store.lineupDates].sort().map((date) => store.getDailyLineup(date)),
  );
  return {
    roster: await store.getRoster(),
    fund: await store.getTeamFund({ includeHistory: true }),
    // The seeded lineup has no time of its own, so each seed stamps another.
    lineups: lineups.map((lineup) => ({ ...lineup!, updatedAt: null })),
    matches: (await store.listMatches()).map((match) => match.id),
    reviews: await store.listSessionReviews(),
  };
}

async function refusal(project: FakeProject) {
  const before = await contents(project);
  const result = await smoke(project);
  expect(result.ok).toBe(false);
  expect(await contents(project)).toEqual(before);
  expect(result.lines[0]).toMatch(/^REFUSED .*changed nothing/);
  expect(result.lines.filter((line) => /^(PASS|FAIL)/.test(line))).toEqual([]);
  return result.lines.slice(1).join("\n");
}

describe("Smoke check: a project that holds real data", () => {
  it("refuses a Team Fund with a Fund Entry", async () => {
    const project = await seededProject();
    await project.store.appendFundEntry(
      { kind: "income", amount: 500000, reason: "Góp quỹ", revision: 0 },
      ADMIN_ID,
    );

    expect(await refusal(project)).toMatch(/1 Fund Entry in the Team Fund/);
  });

  it("refuses a confirmed Daily Lineup", async () => {
    const project = await seededProject();
    const [seeded] = await contents(project).then((c) => c.lineups);
    await project.store.upsertDailyLineup(
      {
        date: "2026-12-22",
        revision: 0,
        blue: seeded!.memberIds.slice(0, 5),
        red: seeded!.memberIds.slice(5),
      },
      ADMIN_ID,
      "2026-12-22",
    );

    expect(await refusal(project)).toMatch(/Daily Lineup for 2026-12-22/);
  });

  it("refuses an edited Member", async () => {
    const project = await seededProject();
    const [member] = (await project.store.getRoster()).members;
    await project.store.updateMemberProfile(
      { id: member.id, revision: 27, tag: "captain", accounts: member.accounts },
      ADMIN_ID,
    );

    const found = await refusal(project);
    expect(found).toContain(member.name);
    expect(found).toMatch(/roster revision is 28/);
  });

  it("refuses a Match and a Session Review that are not in this repository", async () => {
    const project = await seededProject();
    const matches = await project.store.listMatches();
    await project.store.replaceMatches([
      ...matches,
      { ...matches[0], id: "VN2-9999999999", seq: matches.length + 1 },
    ]);
    await project.store.upsertSessionReviews([
      { date: "2026-12-20", reviewedMatches: {}, players: {} },
    ]);

    const found = await refusal(project);
    expect(found).toContain("VN2-9999999999");
    expect(found).toContain("Session Review for 2026-12-20");
  });
});

describe("Smoke check: seed, history import, and revisions", () => {
  it("leaves an empty project holding exactly what seed and import write", async () => {
    const project = new FakeProject();

    const { ok, lines, failed } = await smoke(project);

    expect(failed).toEqual([]);
    expect(ok).toBe(true);
    expect(await contents(project)).toEqual(await contents(await seededProject()));
    expect(lines).toContain(
      "PASS  seed and history import run twice and the second run changes nothing",
    );
    const { length: matchCount } = await project.store.listMatches();
    expect(lines).toContain(
      `PASS  every Match keeps its Source Fingerprint (${matchCount} Matches)`,
    );
    expect(lines).toContain(
      "PASS  every Session Review matches its stored Matches (3 Session Reviews)",
    );
    for (const name of ["Member edits", "Daily Lineup confirmations", "Fund Entries"]) {
      expect(lines).toContain(
        `PASS  two simultaneous ${name} at one revision: one saved, one CONFLICT`,
      );
    }
    expect(lines).toContain("PASS  seed after a Member edit keeps the edit");
    expect(lines).toContain(
      "PASS  the project holds only what seed and import wrote",
    );
  });

  it("can run again on the same project", async () => {
    const project = new FakeProject();
    await smoke(project);

    const { failed } = await smoke(project);

    expect(failed).toEqual([]);
    expect(await contents(project)).toEqual(await contents(await seededProject()));
  });
});

// The markers are written out, because a run has to know what an older run left behind.
const TEST_TAG = "bpm-smoke-a";
const TEST_REASON = "bpm-smoke-check: test entry";
const TEST_DATE = "2000-01-01";

/** A seeded project on which a run was cut off before it removed its test writes. */
async function cutOffProject(): Promise<FakeProject> {
  const project = await seededProject();
  const { store } = project;
  const [member] = (await store.getRoster()).members;
  await store.updateMemberProfile(
    { id: member.id, revision: 27, tag: TEST_TAG, accounts: member.accounts },
    ADMIN_ID,
  );
  const [lineup] = (await contents(project)).lineups;
  await store.upsertDailyLineup(
    {
      date: TEST_DATE,
      revision: 0,
      blue: lineup.memberIds.slice(0, 5),
      red: lineup.memberIds.slice(5),
    },
    ADMIN_ID,
    TEST_DATE,
  );
  await store.appendFundEntry(
    { kind: "balance", amount: 1, reason: TEST_REASON, revision: 0 },
    ADMIN_ID,
  );
  return project;
}

describe("Smoke check: leftovers and failures", () => {
  it("removes what a cut-off run left, then passes", async () => {
    const project = await cutOffProject();

    const { failed } = await smoke(project);

    expect(failed).toEqual([]);
    expect(await contents(project)).toEqual(await contents(await seededProject()));
  });

  it("leaves the leftovers alone when the project also holds real data", async () => {
    const project = await cutOffProject();
    await project.store.appendFundEntry(
      { kind: "income", amount: 500000, reason: "Góp quỹ", revision: 1 },
      ADMIN_ID,
    );

    expect(await refusal(project)).toMatch(/1 Fund Entry in the Team Fund/);
  });

  it("refuses an edit made on top of a leftover, rather than seeding over it", async () => {
    const project = await cutOffProject();
    const [, other] = (await project.store.getRoster()).members;
    await project.store.updateMemberProfile(
      { id: other.id, revision: 28, tag: "captain", accounts: other.accounts },
      ADMIN_ID,
    );

    const found = await refusal(project);
    expect(found).toContain(other.name);
    expect(found).toMatch(/roster revision is 29/);
  });

  it("removes its test writes when a revision check does not hold", async () => {
    /** Saves every Fund Entry, whatever revision it names. */
    class NoFundRevision extends FakeStore {
      override async appendFundEntry(
        ...[input, adminId]: Parameters<MemoryStore["appendFundEntry"]>
      ) {
        try {
          return await super.appendFundEntry(input, adminId);
        } catch {
          const { revision } = await this.getTeamFund();
          return super.appendFundEntry({ ...input, revision }, adminId);
        }
      }
    }
    const project = new FakeProject();
    project.store = new NoFundRevision();

    const { ok, failed } = await smoke(project);

    expect(ok).toBe(false);
    expect(failed).toEqual([
      "FAIL  two simultaneous Fund Entries at one revision: one saved, one CONFLICT: both calls were saved",
    ]);
    expect((await project.store.getTeamFund()).revision).toBe(0);
  });

  it("removes both test tags when the Member revision check does not hold", async () => {
    /** Saves every Member edit, whatever revision it names. */
    class NoRosterRevision extends FakeStore {
      override async updateMemberProfile(
        ...[input, adminId]: Parameters<MemoryStore["updateMemberProfile"]>
      ) {
        try {
          return await super.updateMemberProfile(input, adminId);
        } catch {
          const { revision } = await this.getRoster();
          return super.updateMemberProfile({ ...input, revision }, adminId);
        }
      }
    }
    const project = new FakeProject();
    project.store = new NoRosterRevision();

    const { ok, failed } = await smoke(project);

    expect(ok).toBe(false);
    expect(failed).toEqual([
      "FAIL  two simultaneous Member edits at one revision: one saved, one CONFLICT: both calls were saved",
    ]);
    expect(await contents(project)).toEqual(await contents(await seededProject()));
  });

  it("does not seed over an edit that an Admin made during the run", async () => {
    let otherId = "";
    /** An Admin edits another Member right after the check's own edit. */
    class BusyProject extends FakeStore {
      override async updateMemberProfile(
        ...args: Parameters<MemoryStore["updateMemberProfile"]>
      ) {
        const roster = await super.updateMemberProfile(...args);
        if (!otherId) {
          const [, other] = roster.members;
          otherId = other.id;
          await super.updateMemberProfile(
            { id: other.id, revision: roster.revision, tag: "captain", accounts: other.accounts },
            ADMIN_ID,
          );
        }
        return roster;
      }
    }
    const project = new FakeProject();
    project.store = new BusyProject();

    const { ok, failed } = await smoke(project);

    expect(ok).toBe(false);
    expect(failed).toContainEqual(
      expect.stringMatching(/test writes of this run are removed: the roster was edited/),
    );
    const roster = await project.store.getRoster();
    expect(roster.members.find((member) => member.id === otherId)?.tag).toBe("captain");
  });

  it("names the migration of a missing function and still runs the other checks", async () => {
    class NoHistoryFunction extends FakeStore {
      override async replaceMatches(): Promise<never> {
        throw new Error(
          "Could not find the function public.replace_match_history(p_matches) in the schema cache",
        );
      }
    }
    const project = new FakeProject();
    project.store = new NoHistoryFunction();
    project.anonAnswers.set("replace_match_history", {
      code: "PGRST202",
      message:
        "Could not find the function public.replace_match_history(p_matches) in the schema cache",
    });

    const { ok, lines, failed } = await smoke(project);

    expect(ok).toBe(false);
    const missing =
      "replace_match_history is missing: apply supabase/migrations/0003_replace_match_history.sql";
    expect(failed[0]).toContain(`function replace_match_history: ${missing}`);
    expect(failed[1]).toContain(`changes nothing: ${missing}`);
    expect(lines).toContain(
      "PASS  two simultaneous Fund Entries at one revision: one saved, one CONFLICT",
    );
    expect((await project.store.getTeamFund()).revision).toBe(0);
  });

  it("writes nothing while a table is missing, and names its migration", async () => {
    const project = new FakeProject();
    const missing = (table: string) => ({
      code: "PGRST205",
      message: `Could not find the table 'public.${table}' in the schema cache`,
    });
    for (const table of ["match_players", "session_reviews"] as const) {
      project.tableErrors.set(table, missing(table));
    }

    const { ok, failed } = await smoke(project);

    expect(ok).toBe(false);
    const apply = "apply supabase/migrations/0002_history_and_reviews.sql";
    expect(failed[0]).toContain(`table match_players: match_players is missing: ${apply}`);
    expect(failed[1]).toContain(`table session_reviews: session_reviews is missing: ${apply}`);
    expect(failed).toContainEqual(
      expect.stringMatching(/Fund Entries.*: not run/),
    );
    expect((await project.store.getRoster()).members).toEqual([]);
  });

  it("does not read the local files of the old server, which hold real data", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "bpm-smoke-test-"));
    try {
      await cp("tests/fixtures", path.join(cwd, "tests/fixtures"), { recursive: true });
      await cp("lich-su-bang-xep-hang-lol.md", path.join(cwd, "lich-su-bang-xep-hang-lol.md"));
      await mkdir(path.join(cwd, "site-bxh-lol/.local"), { recursive: true });
      await writeFile(
        path.join(cwd, "site-bxh-lol/.local/team-fund.json"),
        JSON.stringify({ balance: 900000, revision: 3 }),
      );
      const project = new FakeProject();

      const { failed } = await smoke(project, cwd);

      expect(failed).toEqual([]);
      expect((await project.store.getTeamFund()).balance).toBeNull();
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  });
});
