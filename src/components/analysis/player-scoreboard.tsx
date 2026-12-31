import { formatPoints, splitRiotId } from "@/lib/domain/format";
import { cn } from "@/lib/utils";
import { scoreTone } from "@/components/ui/score-tone";
import type { PersonView } from "./session-view";

/** Switches in place, and leaves new-tab clicks to the browser. */
function selectInPlace(id: string, onSelect: (id: string) => void) {
  return (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onSelect(id);
  };
}

/** Every participant of the Session, highest total first. */
export function PlayerScoreboard({
  people,
  selectedId,
  onSelect,
}: {
  people: PersonView[];
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <section aria-labelledby="scoreboard-title" className="space-y-2">
      <h2 id="scoreboard-title" className="text-sm font-semibold">
        Cộng/trừ buổi
      </h2>
      <ol className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:bg-esports-panel lg:p-3">
        {people.map((person) => (
          <li key={person.id} className="shrink-0 lg:min-w-0">
            <a
              href={`?player=${encodeURIComponent(person.id)}`}
              aria-current={person.id === selectedId ? "true" : undefined}
              // The server renders this list too, where no handler may be set.
              onClick={onSelect && selectInPlace(person.id, onSelect)}
              className={cn(
                "flex min-h-11 items-center justify-between gap-2 rounded-full bg-esports-panel px-4 transition-colors hover:bg-esports-surface lg:rounded-xl lg:bg-transparent lg:px-3",
                person.id === selectedId &&
                  "bg-esports-accent text-esports-bg hover:bg-esports-accent lg:bg-esports-accent/15 lg:text-esports-text lg:hover:bg-esports-accent/15",
              )}
            >
              <span className="truncate text-sm font-semibold">
                {splitRiotId(person.name).main}
              </span>
              <span
                className={cn(
                  "shrink-0 font-display text-lg font-bold tabular-nums",
                  scoreTone(person.total),
                  // On the filled pill the sign carries the direction.
                  person.id === selectedId && "max-lg:text-esports-bg",
                )}
              >
                {formatPoints(person.total, { signed: true })}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
