import { splitRiotId } from "@/lib/domain/format";
import { cn } from "@/lib/utils";

/** Riot ID with its game name in front and the group tag (or tag line) underneath. */
export function PlayerName({
  name,
  tag = "",
  className,
  children,
}: {
  name: string;
  tag?: string;
  className?: string;
  /** Extra text on the second line. */
  children?: React.ReactNode;
}) {
  const riotId = splitRiotId(name);
  const subtitle = tag ? `#${tag}` : riotId.tag;

  return (
    <span className={cn("block min-w-0", className)}>
      <span className="block truncate font-semibold" title={name}>
        {riotId.main}
      </span>
      {(subtitle || children) && (
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-normal text-esports-muted">
          {subtitle && <span className="truncate">{subtitle}</span>}
          {children}
        </span>
      )}
    </span>
  );
}
