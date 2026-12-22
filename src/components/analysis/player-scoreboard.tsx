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
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {people.map((person) => (
          <li key={person.id} className="min-w-0">
            <a
              href={`?player=${encodeURIComponent(person.id)}`}
              aria-current={person.id === selectedId ? "true" : undefined}
              // The server renders this list too, where no handler may be set.
              onClick={onSelect && selectInPlace(person.id, onSelect)}
              className={cn(
                "flex h-full items-center justify-between gap-2 rounded-lg border border-esports-border bg-esports-panel px-3 py-2 transition-colors hover:bg-esports-surface",
                person.id === selectedId &&
                  "border-esports-violet bg-esports-violet/15",
              )}
            >
              <span className="truncate text-sm">
                {splitRiotId(person.name).main}
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-semibold tabular-nums",
                  scoreTone(person.total),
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
