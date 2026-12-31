"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { PlayerLayout } from "./player-layout";
import { PlayerReport } from "./player-report";
import { PlayerScoreboard } from "./player-scoreboard";
import { selectPerson } from "./select-person";
import type { PersonView } from "./session-view";

/**
 * Shows one participant's report, chosen by `?player=`. It reads the query in the
 * browser, so the page itself stays cached.
 */
export function PlayerSwitcher({ people }: { people: PersonView[] }) {
  const pathname = usePathname();
  const requested = useSearchParams()?.get("player") ?? null;
  const selected = selectPerson(people, requested);

  // Next.js follows the History API, so this switches without a server request.
  const choose = (id: string) =>
    window.history.pushState(
      null,
      "",
      `${pathname}?player=${encodeURIComponent(id)}`,
    );

  return (
    <PlayerLayout
      list={<PlayerScoreboard people={people} selectedId={selected?.id} onSelect={choose} />}
    >
      {selected ? (
        // The key closes the panels opened for the previous participant.
        <PlayerReport key={selected.id} person={selected} />
      ) : (
        <div className="rounded-xl border border-esports-border bg-esports-panel p-5">
          <h2 className="font-semibold">Chưa có báo cáo cho người chơi này</h2>
          <p className="mt-1 text-sm text-esports-muted">
            Người này không đánh trong buổi. Hãy chọn một người ở trên.
          </p>
        </div>
      )}
    </PlayerLayout>
  );
}
