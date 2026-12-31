import type { DailyLineup } from "@/lib/domain/types";
import { FacingTeams } from "./facing-teams";

/** The two confirmed teams side by side, without Slot numbers. */
export function LineupTable({ lineup }: { lineup: DailyLineup }) {
  return (
    <div className="space-y-2">
      <div aria-hidden="true" className="grid grid-cols-2 gap-2 text-center font-display text-xl font-bold uppercase">
        <span className="text-esports-blue">Đội Xanh</span>
        <span className="text-esports-red">Đội Đỏ</span>
      </div>
      <FacingTeams
        blue={lineup.blue.map((name) => ({ name }))}
        red={lineup.red.map((name) => ({ name }))}
      />
    </div>
  );
}
