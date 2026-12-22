import { runAccessChecks } from "./access-checks";
import { removeTestWrites } from "./cleanup";
import { checkFinalState, runDataChecks } from "./data-checks";
import { describeFailure } from "./describe-failure";
import { type ExpectedState, loadExpectedState } from "./expected-state";
import { findForeignData } from "./foreign-data";
import { type SmokeProject, TABLES } from "./project";
import { seedAndImport } from "./project-data";
import { createReporter } from "./report";

export interface RunSmokeCheckOptions {
  /** Receives one line per check. */
  report: (line: string) => void;
  /** The checkout whose data the seed and the import read. */
  cwd?: string;
}

/**
 * Runs every check and resolves to false if any failed, or if the project holds real
 * data and the check refused to start.
 */
export async function runSmokeCheck(
  project: SmokeProject,
  options: RunSmokeCheckOptions,
): Promise<boolean> {
  const { report, cwd = process.cwd() } = options;
  const expected = await loadExpectedState(cwd);

  const inspection = await inspect(project, expected);
  if (inspection.found.length > 0) {
    report(
      "REFUSED  This project holds data that seed and import would not have put there. The check did not start and changed nothing.",
    );
    for (const item of inspection.found) report(`  found: ${item}`);
    return false;
  }

  const reporter = createReporter(report);
  await runAccessChecks(project, reporter);

  if (inspection.blocked) reporter.block(inspection.blocked);
  const commands = seedAndImport(project, expected, cwd);
  const removeLeftovers = () => removeTestWrites(project, expected, commands.seed);
  await reporter.check("test writes of an earlier run are removed", removeLeftovers);
  await runDataChecks(project, expected, commands, reporter);
  await reporter.check("the test writes of this run are removed", removeLeftovers);
  await checkFinalState(project, expected, reporter);
  return reporter.allPassed();
}

/**
 * Looks for real data before anything is written. A project that cannot be read
 * completely might hold some, so nothing is written to it either.
 */
async function inspect(
  project: SmokeProject,
  expected: ExpectedState,
): Promise<{ found: string[]; blocked?: string }> {
  const errors = await Promise.all(TABLES.map((table) => project.tableError(table)));
  if (errors.some(Boolean)) {
    return { found: [], blocked: "every table must be readable first" };
  }
  try {
    return {
      found: await findForeignData(project, expected, { allowLeftovers: true }),
    };
  } catch (error) {
    return {
      found: [],
      blocked: `the project could not be read: ${describeFailure(error)}`,
    };
  }
}
