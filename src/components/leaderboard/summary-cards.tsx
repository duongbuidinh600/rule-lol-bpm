import Link from "next/link";
import { Swords, Users, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatCount } from "@/lib/domain/format";
import { cn } from "@/lib/utils";

function StatCard({
  icon: Icon,
  value,
  label,
  href,
}: {
  icon: LucideIcon;
  value: number;
  label: string;
  href: string;
}) {
  return (
    <Link href={href} className="rounded-xl">
      <Card className="flex h-full items-center gap-3 p-4 transition-colors hover:bg-esports-surface">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-esports-violet/15 text-esports-violet">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-2xl font-bold leading-none tabular-nums">
            {formatCount(value)}
          </span>
          <span className="mt-1 block text-xs text-esports-muted">{label}</span>
        </span>
      </Card>
    </Link>
  );
}

export function SummaryCards({
  memberCount,
  matchCount,
  className,
}: {
  memberCount: number;
  matchCount: number;
  className?: string;
}) {
  return (
    <section
      aria-label="Tổng quan"
      className={cn("grid grid-cols-2 gap-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none", className)}
    >
      <StatCard icon={Users} value={memberCount} label="Thành viên" href="/nguoi-choi" />
      <StatCard icon={Swords} value={matchCount} label="Trận đã ghi" href="/lich-su" />
      {/* TEAM FUND SLOT (Ticket 07): render the Team Fund card inside this element. */}
      <div data-slot="team-fund" className="col-span-2 empty:hidden sm:col-span-1" />
    </section>
  );
}
