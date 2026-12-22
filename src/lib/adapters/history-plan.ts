import { StoreValidationError } from "@/lib/ports/errors";

/*
 * A history import replaces every stored Match with the ledger's. These are the rules
 * `replace_match_history` enforces in Postgres, so that MemoryStore behaves the same.
 */

/** Refuses a history that the unique Match ID and ledger position would reject. */
export function assertUniqueMatches(
  matches: ReadonlyArray<{ id: string; seq?: number }>,
): void {
  if (new Set(matches.map((match) => match.id)).size !== matches.length) {
    throw new StoreValidationError(
      "Import repeats a Match ID. Nothing was changed.",
    );
  }
  const positions = matches.map((match, idx) => match.seq ?? idx + 1);
  if (new Set(positions).size !== positions.length) {
    throw new StoreValidationError(
      "Import repeats a ledger position. Nothing was changed.",
    );
  }
}

/** Returns the stored Matches that `matches` drops, and refuses to drop them unasked. */
export function selectRemovedMatchIds(
  storedIds: string[],
  matches: ReadonlyArray<{ id: string }>,
  allowRemoval: boolean,
): string[] {
  const nextIds = new Set(matches.map((match) => match.id));
  const removedIds = storedIds.filter((id) => !nextIds.has(id));
  if (removedIds.length > 0 && !allowRemoval) {
    throw new StoreValidationError(
      `Import would remove ${removedIds.length} stored Match(es): ${removedIds.join(", ")}. Nothing was changed. If the ledger is right, run the import again with --allow-removal.`,
    );
  }
  return removedIds;
}
