import { rankMembers } from "@/lib/domain/team-split";
import { getStore } from "@/lib/runtime/services";
import { lastMatchMemberIds } from "./last-match";

/** What the picker needs from the Store. Today's lineup is read by the browser. */
export async function loadTeamSplit() {
  const store = getStore();
  const [roster, latest, lastMatch] = await Promise.all([
    store.getRoster(),
    store.getLatestStandings(),
    store.getLastMatch(),
  ]);
  return {
    ranked: rankMembers(latest?.standings ?? [], roster.members),
    lastMatchIds: lastMatchMemberIds(lastMatch ?? undefined, roster.members),
  };
}
