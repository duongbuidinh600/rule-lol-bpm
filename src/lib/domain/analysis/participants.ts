/* Who played in a set of Matches, one entry per Member or unknown participant. */
import { findActiveMember } from "../member-identity";
import type { Match, MatchPlayer, Member, Roster } from "../types";
import { sum } from "./numbers";

export type ProfilesInput = Roster | Member[] | null | undefined;

export interface AnalysisParticipantEntry {
  match: Match;
  person: MatchPlayer;
  index: number;
}

export interface AnalysisParticipant {
  id: string;
  name: string;
  tag: string;
  entries: AnalysisParticipantEntry[];
  total: number | null;
}

export function analysisLink(date: string, id = ""): string {
  const base = `/phan-tich/${encodeURIComponent(date)}`;
  return id ? `${base}?player=${encodeURIComponent(id)}` : base;
}

export function participants(
  matches: Match[],
  profiles?: ProfilesInput,
): AnalysisParticipant[] {
  const members = (Array.isArray(profiles) ? profiles : profiles?.members) ?? [];
  const people = new Map<string, Omit<AnalysisParticipant, "total">>();
  for (const [index, match] of matches.entries()) {
    for (const person of match.players) {
      const profile = findActiveMember(person, members);
      const id = profile?.id ?? person.id;
      if (!people.has(id)) {
        people.set(id, {
          id,
          name: profile?.accounts[0] ?? person.name,
          tag: profile?.tag ?? "",
          entries: [],
        });
      }
      people.get(id)!.entries.push({ match, person, index });
    }
  }
  return [...people.values()]
    .map((p) => ({ ...p, total: sum(p.entries.map((e) => e.person.delta)) }))
    .sort(
      (a, b) =>
        (b.total ?? -Infinity) - (a.total ?? -Infinity) ||
        a.name.localeCompare(b.name, "vi"),
    );
}
