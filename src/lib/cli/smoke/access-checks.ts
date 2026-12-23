import { describeFailure } from "./describe-failure";
import {
  type DatabaseError,
  FUNCTIONS,
  type SmokeProject,
  TABLE_ACTIONS,
  TABLES,
} from "./project";
import type { Reporter } from "./report";

/** Postgres "insufficient privilege". Anything else, an empty answer too, is no refusal. */
const PERMISSION_DENIED = "42501";

function assertRefused(error: DatabaseError | null, attempt: string): void {
  if (error?.code === PERMISSION_DENIED) return;
  if (!error) throw new Error(`${attempt} was allowed`);
  const reason = describeFailure(error);
  throw new Error(
    reason === error.message ? `${attempt} was not refused: ${reason}` : reason,
  );
}

/** Checks that need only the two keys and write nothing. */
export async function runAccessChecks(
  project: SmokeProject,
  reporter: Reporter,
): Promise<void> {
  await reporter.check("public sign-up is off", async () => {
    const settings = await project.authSettings();
    if (settings.disable_signup !== true) {
      throw new Error(
        'anyone can create an account: turn off "Allow new users to sign up" in Authentication',
      );
    }
  });

  for (const table of TABLES) {
    await reporter.check(`the secret key can read table ${table}`, async () => {
      const error = await project.tableError(table);
      if (error) throw error;
    });
  }

  for (const table of TABLES) {
    await reporter.check(
      `the public key is refused on table ${table} (${TABLE_ACTIONS.join(", ")})`,
      async () => {
        const problems: string[] = [];
        for (const action of TABLE_ACTIONS) {
          try {
            assertRefused(await project.anonAccess(table, action), action);
          } catch (error) {
            problems.push((error as Error).message);
          }
        }
        if (problems.length > 0) throw new Error(problems.join("; "));
      },
    );
  }

  for (const fn of FUNCTIONS) {
    await reporter.check(`the public key is refused on function ${fn}`, async () => {
      assertRefused(await project.anonCall(fn), "the call");
    });
  }
}
