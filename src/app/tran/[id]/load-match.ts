import { notFound } from "next/navigation";
import { identifyParticipant } from "@/lib/domain/member-identity";
import { getStore } from "@/lib/runtime/services";

/** A Match with its place in the Session and the group tag of each participant. */
export async function loadMatch(id: string) {
  const store = getStore();
  const match = await store.getMatchById(id);
  if (!match) notFound();

  const [sessionMatches, roster] = await Promise.all([
    store.listMatchesByDate(match.date),
    store.getRoster(),
  ]);

  return {
    match,
    roster,
    sessionMatches,
    number: sessionMatches.findIndex((candidate) => candidate.id === match.id) + 1,
    tags: new Map(
      match.players.map((player) => [
        player.id,
        identifyParticipant(player, roster.members).tag,
      ]),
    ),
  };
}
