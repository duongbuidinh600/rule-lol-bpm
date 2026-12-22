import { describeFailure } from "./describe-failure";

export interface Reporter {
  /**
   * Runs one check and prints its line. A check passes by returning (optionally with a
   * note for the line) and fails by throwing.
   */
  check(name: string, run: () => Promise<string | void>): Promise<void>;
  /** From now on, reports each check as failed without running it. */
  block(reason: string): void;
  allPassed(): boolean;
}

export function createReporter(print: (line: string) => void): Reporter {
  let failures = 0;
  let blocked: string | null = null;
  return {
    async check(name, run) {
      try {
        if (blocked) throw new Error(`not run: ${blocked}`);
        const note = await run();
        print(`PASS  ${name}${note ? ` (${note})` : ""}`);
      } catch (error) {
        failures += 1;
        print(`FAIL  ${name}: ${describeFailure(error)}`);
      }
    },
    block(reason) {
      blocked = reason;
    },
    allPassed: () => failures === 0,
  };
}
