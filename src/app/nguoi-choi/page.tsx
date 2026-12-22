import type { Metadata } from "next";
import { MemberDirectory } from "@/components/members/member-directory";
import { officialRanksByMember } from "@/components/members/member-directory-model";
import { getStore } from "@/lib/runtime/services";

export const metadata: Metadata = {
  title: "Danh sách người chơi",
};

export const revalidate = 60;

export default async function PlayersDirectoryPage() {
  const store = getStore();
  const [roster, latest] = await Promise.all([
    store.getRoster(),
    store.getLatestStandings(),
  ]);

  return (
    <MemberDirectory
      initialRoster={roster}
      officialRanks={officialRanksByMember(
        latest?.standings ?? [],
        roster.members,
      )}
    />
  );
}
