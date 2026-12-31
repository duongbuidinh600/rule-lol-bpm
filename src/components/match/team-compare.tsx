import { versusShare } from "@/lib/domain/arena-view";
import { formatCount } from "@/lib/domain/format";
import { teamGroups, type StatTotals } from "@/lib/domain/match-view";
import type { Match, TeamObjectives } from "@/lib/domain/types";

const STATS: Array<{ key: keyof StatTotals; label: string }> = [
  { key: "gold", label: "Vàng" },
  { key: "damage", label: "Sát thương" },
  { key: "cs", label: "CS" },
  { key: "vision", label: "Tầm nhìn" },
];

const OBJECTIVES: Array<{ key: keyof TeamObjectives; label: string }> = [
  { key: "tru", label: "Trụ" },
  { key: "rong", label: "Rồng" },
  { key: "baron", label: "Baron" },
  { key: "su_gia", label: "Sứ Giả" },
  { key: "bo_hu_khong", label: "Bọ Hư Không" },
  { key: "rong_ngan_tuoi", label: "Rồng Ngàn Tuổi" },
];

/** Both teams' totals and objectives, as bars that meet in the middle. */
export function TeamCompare({ match }: { match: Match }) {
  const teams = teamGroups(match);
  const total = (side: "blue" | "red", key: keyof StatTotals) =>
    teams.find((team) => team.side === side)?.totals[key];

  const rows = [
    ...STATS.map(({ key, label }) => ({ label, blue: total("blue", key), red: total("red", key) })),
    ...OBJECTIVES.map(({ key, label }) => ({
      label,
      key,
      blue: match.objectives?.blue?.[key],
      red: match.objectives?.red?.[key],
    })).filter(
      // The Elder Dragon is rare enough to be listed only when somebody took it.
      (row) => (row.key === "rong_ngan_tuoi" ? (row.blue ?? 0) + (row.red ?? 0) > 0 : row.blue != null || row.red != null),
    ),
  ];

  return (
    <section aria-label="So sánh hai đội" className="space-y-2.5 rounded-2xl bg-esports-panel p-4">
      {rows.filter(({ label }) => PRIMARY.includes(label)).map(Bar)}
      {/* A phone shows the three that decide most, so the lanes are in reach. */}
      <details className="lg:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center justify-center text-sm font-semibold text-esports-accent">
          Thêm chỉ số
        </summary>
        <div className="space-y-2.5">{rows.filter(({ label }) => !PRIMARY.includes(label)).map(Bar)}</div>
      </details>
      <div className="hidden space-y-2.5 lg:block">{rows.filter(({ label }) => !PRIMARY.includes(label)).map(Bar)}</div>
    </section>
  );
}

const PRIMARY = ["Vàng", "Sát thương", "Trụ"];

function Bar({ label, blue, red }: { label: string; blue?: number | null; red?: number | null }) {
  const share = versusShare(blue, red);
  return (
          <div key={label}>
            <p className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
              <span className="font-display text-lg font-bold tabular-nums text-esports-blue">
                <span className="sr-only">Đội Xanh </span>
                {formatCount(blue)}
              </span>
              <span className="text-xs text-esports-muted">{label}</span>
              <span className="text-right font-display text-lg font-bold tabular-nums text-esports-red">
                <span className="sr-only">Đội Đỏ </span>
                {formatCount(red)}
              </span>
            </p>
            <div aria-hidden="true" className="flex h-1.5 gap-1">
              <span className="rounded-full bg-esports-blue" style={{ width: `${share.blue}%` }} />
              <span className="ml-auto rounded-full bg-esports-red" style={{ width: `${share.red}%` }} />
            </div>
          </div>
  );
}
