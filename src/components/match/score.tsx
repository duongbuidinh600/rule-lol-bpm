import { Badge, gradeToBadgeVariant } from "@/components/ui/badge";
import { formatPoints, MISSING_VALUE } from "@/lib/domain/format";
import { cn } from "@/lib/utils";

function toneOf(value: number | null | undefined): string {
  if (!value) return "text-esports-muted";
  return value > 0 ? "text-esports-gain" : "text-esports-loss";
}

/** A score change, coloured by its direction. */
export function SignedPoints({
  value,
  className,
}: {
  value: number | null | undefined;
  className?: string;
}) {
  return (
    <span className={cn("tabular-nums", toneOf(value), className)}>
      {formatPoints(value, { signed: true })}
    </span>
  );
}

export function GradeBadge({ grade }: { grade: string }) {
  return (
    <Badge
      variant={gradeToBadgeVariant(grade)}
      className="min-w-8 justify-center px-1.5"
    >
      {grade || MISSING_VALUE}
    </Badge>
  );
}
