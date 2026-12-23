import Link from "next/link";
import { Swords, Users, type LucideIcon } from "lucide-react";
import { formatCount } from "@/lib/domain/format";

/** Laid out like the Team Fund card that shares the row. */
function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  hint: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-esports-border bg-esports-panel p-5 shadow-sm transition-colors hover:border-esports-violet/50"
    >
      <span className="flex items-center gap-2 text-sm text-esports-muted">
        <Icon aria-hidden="true" className="size-4 text-esports-violet" />
        {label}
      </span>
      <span className="mt-2 block text-2xl font-bold tabular-nums">{formatCount(value)}</span>
      <span className="mt-1 block text-xs text-esports-muted">{hint}</span>
    </Link>
  );
}

export function SummaryCards({
  memberCount,
  matchCount,
  children,
}: {
  memberCount: number;
  matchCount: number;
  /** The Team Fund card. */
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-label="Tổng quan"
      className="grid grid-cols-2 gap-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none"
    >
      <StatCard
        icon={Users}
        label="Thành viên"
        value={memberCount}
        hint="Xem danh sách"
        href="/nguoi-choi"
      />
      <StatCard
        icon={Swords}
        label="Trận đã ghi"
        value={matchCount}
        hint="Xem lịch sử"
        href="/lich-su"
      />
      <div data-slot="team-fund" className="col-span-2 empty:hidden sm:col-span-1 *:h-full">
        {children}
      </div>
    </section>
  );
}
