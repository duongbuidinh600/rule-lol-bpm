import { AuthError, TooManyAttemptsError } from "@/lib/ports/errors";

const MAX_FAILURES = 10;
const WINDOW_MS = 5 * 60_000;
/** Above this many addresses, the ones with nothing recent are dropped. */
const PRUNE_ABOVE = 1000;

export interface AttemptLimit {
  /**
   * Runs one sign-in or refresh for an address, or refuses it unasked. `null` and
   * `AuthError` count as failures; any other error says nothing about the credentials.
   */
  attempt<T>(address: string, ask: () => Promise<T | null>): Promise<T | null>;
}

/** Counts in memory, so each running instance of the site counts for itself. */
export function createAttemptLimit(): AttemptLimit {
  const counted = new Map<string, number[]>();
  const recent = (address: string): number[] =>
    (counted.get(address) ?? []).filter((at) => Date.now() - at < WINDOW_MS);

  const prune = (): void => {
    if (counted.size <= PRUNE_ABOVE) return;
    for (const address of [...counted.keys()]) {
      if (!recent(address).length) counted.delete(address);
    }
  };

  const forget = (address: string, at: number): void => {
    const list = counted.get(address) ?? [];
    const index = list.indexOf(at);
    counted.set(address, list.filter((_, i) => i !== index));
  };

  return {
    async attempt(address, ask) {
      const before = recent(address);
      if (before.length >= MAX_FAILURES) throw new TooManyAttemptsError();
      // Counted before asking, so that requests sent together cannot all pass the check.
      const at = Date.now();
      counted.set(address, [...before, at]);
      prune();
      try {
        const answer = await ask();
        if (answer !== null) forget(address, at);
        return answer;
      } catch (error) {
        if (!(error instanceof AuthError)) forget(address, at);
        throw error;
      }
    },
  };
}
