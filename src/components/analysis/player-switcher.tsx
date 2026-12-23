"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPoints, splitRiotId } from "@/lib/domain/format";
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
    <div className="space-y-5">
      <PlayerScoreboard
        people={people}
        selectedId={selected?.id}
        onSelect={choose}
      />

      <div className="flex items-center gap-3">
        <label
          htmlFor="analysis-player"
          className="shrink-0 text-sm font-semibold text-esports-muted"
        >
          Người chơi
        </label>
        <Select value={selected?.id ?? ""} onValueChange={choose}>
          <SelectTrigger id="analysis-player" className="h-11 sm:max-w-sm">
            <SelectValue placeholder="Chọn người chơi" />
          </SelectTrigger>
          <SelectContent>
            {people.map((person) => (
              <SelectItem key={person.id} value={person.id}>
                {splitRiotId(person.name).main}
                {person.tag ? ` · #${person.tag}` : ""} ·{" "}
                {formatPoints(person.total, { signed: true })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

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
    </div>
  );
}
