import type { Metadata } from "next";
import { loadTeamSplit } from "@/components/team-split/load-team-split";
import { TeamSplitView } from "@/components/team-split/team-split-view";

export const metadata: Metadata = {
  title: "Chia team",
};

// Not cached: a stale copy would split teams by outdated ranks.
export const dynamic = "force-dynamic";

export default async function TeamSplitPage() {
  const data = await loadTeamSplit().catch((error: unknown) => {
    console.error("Could not load the team splitter:", error);
    return { ranked: [], lastMatchIds: null };
  });
  return <TeamSplitView {...data} />;
}
