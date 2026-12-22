import type { PersonView } from "./session-view";

/**
 * Resolves `?player=`. The value is a Member ID, or a participant reference.
 * A reference also finds its Member, so a link shared before a Riot ID was
 * linked keeps working. Returns null for someone who did not play.
 */
export function selectPerson<T extends Pick<PersonView, "id" | "refs">>(
  people: T[],
  requested: string | null,
): T | null {
  if (!requested) return people[0] ?? null;
  return (
    people.find((person) => person.id === requested) ??
    people.find((person) => person.refs.includes(requested)) ??
    null
  );
}
