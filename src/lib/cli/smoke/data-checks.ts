import { sourceFingerprint } from "@/lib/domain/analysis";
import { StoreConflictError } from "@/lib/ports/errors";
import type { ExpectedState } from "./expected-state";
import { findForeignData, sameData } from "./foreign-data";
import {
  FUND_MARKER,
  hasMarkerTag,
  LINEUP_MARKER,
  SMOKE_ADMIN,
  TAG_MARKER,
} from "./markers";
import type { SmokeProject } from "./project";
import { readProject, type seedAndImport } from "./project-data";
import type { Reporter } from "./report";

type Commands = ReturnType<typeof seedAndImport>;

/** Makes two calls at the same revision and requires one saved and one CONFLICT. */
async function race(
  first: () => Promise<unknown>,
  second: () => Promise<unknown>,
): Promise<void> {
  const results = await Promise.allSettled([first(), second()]);
  const failures = results.flatMap((result) =>
    result.status === "rejected" ? [result.reason] : [],
  );
  const unexpected = failures.find(
    (error) => !(error instanceof StoreConflictError),
  );
  if (unexpected) throw unexpected;
  if (failures.length === 0) throw new Error("both calls were saved");
  if (failures.length === 2)
    throw new Error("both calls got CONFLICT, so none was saved");
}

const raceName = (what: string) =>
  `two simultaneous ${what} at one revision: one saved, one CONFLICT`;

async function checkRerun(
  project: SmokeProject,
  { seed, importHistory }: Commands,
  reporter: Reporter,
): Promise<void> {
  await reporter.check(
    "seed and history import run twice and the second run changes nothing",
    async () => {
      await seed();
      await importHistory();
      const first = await readProject(project);
      await seed();
      await importHistory();
      const second = await readProject(project);
      const changed = Object.keys(first).filter(
        (part) =>
          !sameData(
            first[part as keyof typeof first],
            second[part as keyof typeof second],
          ),
      );
      if (changed.length > 0) throw new Error(`changed: ${changed.join(", ")}`);
    },
  );
}

async function checkFingerprints(
  project: SmokeProject,
  expected: ExpectedState,
  reporter: Reporter,
): Promise<void> {
  await reporter.check("every Match keeps its Source Fingerprint", async () => {
    const stored = new Map(
      (await project.store.listMatches()).map((match) => [
        match.id,
        sourceFingerprint(match),
      ]),
    );
    const differing = expected.matches.filter(
      (match) => stored.get(match.id) !== sourceFingerprint(match),
    );
    if (differing.length > 0) {
      throw new Error(
        `differs for ${differing.map((match) => match.id).join(", ")}`,
      );
    }
    return `${expected.matches.length} Matches`;
  });
}

async function checkStoredReviews(
  project: SmokeProject,
  expected: ExpectedState,
  reporter: Reporter,
): Promise<void> {
  await reporter.check(
    "every Session Review matches its stored Matches",
    async () => {
      const reviews = await project.store.listSessionReviews();
      for (const { date } of expected.reviews) {
        const review = reviews[date];
        if (!review) throw new Error(`the review of ${date} is not stored`);
        const matches = await project.store.listMatchesByDate(date);
        for (const [id, fingerprint] of Object.entries(
          review.reviewedMatches,
        )) {
          const match = matches.find((item) => item.id === id);
          if (!match || sourceFingerprint(match) !== fingerprint) {
            throw new Error(
              `the review of ${date} would be hidden: Match ${id} differs`,
            );
          }
        }
      }
      return `${expected.reviews.length} Session Reviews`;
    },
  );
}

async function checkSeedAndImport(
  project: SmokeProject,
  expected: ExpectedState,
  commands: Commands,
  reporter: Reporter,
): Promise<void> {
  await checkRerun(project, commands, reporter);
  await checkFingerprints(project, expected, reporter);
  await checkStoredReviews(project, expected, reporter);
}

const activeMembers = (expected: ExpectedState) =>
  expected.roster.members.filter((member) => !member.archived);

async function checkMemberRevision(
  project: SmokeProject,
  expected: ExpectedState,
  { seed }: Commands,
  reporter: Reporter,
): Promise<void> {
  const { store } = project;
  await reporter.check(raceName("Member edits"), async () => {
    const roster = await store.getRoster();
    const [chosen] = activeMembers(expected);
    const member = roster.members.find((item) => item.id === chosen.id);
    if (!member) throw new Error("the Members are not seeded");
    const edit = (suffix: string) => () =>
      store.updateMemberProfile(
        {
          id: member.id,
          revision: roster.revision,
          tag: `${TAG_MARKER}${suffix}`,
          accounts: member.accounts,
        },
        SMOKE_ADMIN,
      );
    await race(edit("a"), edit("b"));
  });

  await reporter.check("seed after a Member edit keeps the edit", async () => {
    const edited = await store.getRoster();
    if (!edited.members.some(hasMarkerTag)) {
      throw new Error("not tried, because no Member edit was saved");
    }
    await seed();
    if (!sameData(edited, await store.getRoster())) {
      throw new Error("the seed overwrote the edit");
    }
  });
}

async function checkLineupRevision(
  project: SmokeProject,
  expected: ExpectedState,
  reporter: Reporter,
): Promise<void> {
  await reporter.check(raceName("Daily Lineup confirmations"), async () => {
    const ids = activeMembers(expected)
      .slice(0, 10)
      .map((member) => member.id);
    const [first, second] = [ids.slice(0, 5), ids.slice(5)];
    const confirm = (revision: number, blue: string[], red: string[]) => () =>
      project.store.upsertDailyLineup(
        { date: LINEUP_MARKER, revision, blue, red },
        SMOKE_ADMIN,
        LINEUP_MARKER,
      );
    // The first confirmation inserts and a later one updates: two different paths.
    await race(confirm(0, first, second), confirm(0, second, first));
    await race(confirm(1, first, second), confirm(1, second, first));
  });
}

async function checkFundRevision(
  project: SmokeProject,
  reporter: Reporter,
): Promise<void> {
  await reporter.check(raceName("Fund Entries"), async () => {
    const record = (amount: number) => () =>
      project.store.appendFundEntry(
        { kind: "balance", amount, reason: FUND_MARKER, revision: 0 },
        SMOKE_ADMIN,
      );
    await race(record(1), record(2));
  });
}

/** The checks that write. Their test writes stay until `removeTestWrites`. */
export async function runDataChecks(
  project: SmokeProject,
  expected: ExpectedState,
  commands: Commands,
  reporter: Reporter,
): Promise<void> {
  await checkSeedAndImport(project, expected, commands, reporter);
  await checkMemberRevision(project, expected, commands, reporter);
  await checkLineupRevision(project, expected, reporter);
  await checkFundRevision(project, reporter);
  await reporter.check("the health query answers", async () => {
    if (!(await project.store.checkHealth()).ok) throw new Error("it failed");
  });
}

/** After the clean-up: everything from seed and import is there, and nothing else. */
export async function checkFinalState(
  project: SmokeProject,
  expected: ExpectedState,
  reporter: Reporter,
): Promise<void> {
  await reporter.check(
    "the project holds only what seed and import wrote",
    async () => {
      const found = await findForeignData(project, expected);
      const { roster, matches, reviews, lineups } = await readProject(project);
      const missing =
        roster.revision !== expected.roster.revision ||
        matches.length !== expected.matches.length ||
        Object.keys(reviews).length !== expected.reviews.length ||
        lineups.length !== expected.lineups.length;
      if (missing) found.push("not all data of seed and import is there");
      if (found.length > 0) throw new Error(found.join("; "));
    },
  );
}
