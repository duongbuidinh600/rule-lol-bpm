import { ChevronDown } from "lucide-react";

/** A detail that opens on demand and works before any script has run. */
export function Disclosure({
  title,
  hint,
  open = false,
  children,
}: {
  title: string;
  hint?: React.ReactNode;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group border-t border-esports-border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 font-semibold">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-xs text-esports-muted">
          {hint}
        </span>
        <ChevronDown className="size-4 shrink-0 text-esports-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
