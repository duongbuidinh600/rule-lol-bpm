"use client";

import * as React from "react";
import type { ReferenceSplitSlot, TeamSide } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import type { TeamSplit } from "./lineup-draft";
import { rankLabel } from "./rank-label";

interface SwapBoardProps {
  teams: TeamSplit;
  disabled: boolean;
  onSwap: (firstId: string, secondId: string) => void;
}

const SIDES: Record<TeamSide, { label: string; text: string; picked: string }> =
  {
    blue: {
      label: "Đội Xanh",
      text: "text-esports-blue",
      picked: "border-esports-blue bg-esports-blue/20",
    },
    red: {
      label: "Đội Đỏ",
      text: "text-esports-red",
      picked: "border-esports-red bg-esports-red/20",
    },
  };

/**
 * Both teams as buttons: choose a Member, then one on the other team, by tap or
 * keyboard. Buttons are keyed by position so focus stays put after a swap.
 */
export function SwapBoard({ teams, disabled, onSwap }: SwapBoardProps) {
  const [pickedId, setPickedId] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const players = [...teams.blue, ...teams.red];
  const picked = players.find((player) => player.id === pickedId);
  const onBlue = (id: string) => teams.blue.some((player) => player.id === id);

  const choose = (player: ReferenceSplitSlot) => {
    if (picked && onBlue(picked.id) !== onBlue(player.id)) {
      onSwap(picked.id, player.id);
      setPickedId(null);
      setAnnouncement(`Đã đổi ${picked.name} và ${player.name}.`);
      return;
    }
    const next = picked?.id === player.id ? null : player.id;
    setPickedId(next);
    setAnnouncement("");
  };

  return (
    <div
      className="space-y-3"
      onKeyDown={(event) => {
        if (event.key === "Escape") setPickedId(null);
      }}
    >
      <p className="min-h-10 text-sm text-esports-muted">
        {picked
          ? `Đang đổi ${picked.name}. Chọn một người ở đội kia.`
          : "Muốn đổi người: chọn một người, rồi chọn một người ở đội kia."}
      </p>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        {(["blue", "red"] as const).map((side) => (
          <div key={side} role="group" aria-label={SIDES[side].label}>
            <p
              aria-hidden="true"
              className={cn("mb-2 text-sm font-semibold", SIDES[side].text)}
            >
              {SIDES[side].label}
            </p>
            <div className="space-y-2">
              {teams[side].map((player, index) => (
                <button
                  key={index}
                  type="button"
                  disabled={disabled}
                  aria-pressed={player.id === pickedId}
                  onClick={() => choose(player)}
                  className={cn(
                    "flex min-h-14 w-full cursor-pointer touch-manipulation flex-col justify-center rounded-lg border px-3 py-2 text-left transition-colors disabled:opacity-50",
                    player.id === pickedId
                      ? SIDES[side].picked
                      : "border-esports-border bg-esports-surface hover:bg-esports-border/60",
                  )}
                >
                  <span className="w-full break-words text-sm font-semibold">
                    {player.name}
                  </span>
                  <span className="text-xs tabular-nums text-esports-muted">
                    {teams.mode === "slots" && `Suất ${player.slot} · `}
                    {rankLabel(player)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
