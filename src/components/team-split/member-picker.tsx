"use client";

import { hasOfficialScore } from "@/lib/domain/score-split";
import { formatPoints } from "@/lib/domain/format";
import { Button } from "@/components/ui/button";
import type { RankedMember } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { TEAM_PICK_SIZE } from "./lineup-draft";
import { rankLabel } from "./rank-label";

interface MemberPickerProps {
  scoreOnly: boolean;
  ranked: RankedMember[];
  selectedIds: string[];
  lastMatchIds: string[] | null;
  onToggle: (id: string) => void;
  onReplace: (ids: string[]) => void;
  onSplit: () => void;
}

export function MemberPicker({
  scoreOnly,
  ranked,
  selectedIds,
  lastMatchIds,
  onToggle,
  onReplace,
  onSplit,
}: MemberPickerProps) {
  const full = selectedIds.length >= TEAM_PICK_SIZE;
  const eligible = new Set(ranked.filter(hasOfficialScore).map((m) => m.id));
  const available = (id: string) => !scoreOnly || eligible.has(id);
  const validSelection = selectedIds.every(available);

  if (ranked.length === 0) {
    return (
      <p className="text-sm text-esports-muted">Danh sách thành viên trống.</p>
    );
  }

  return (
    <div className="space-y-3">
      {scoreOnly && (
        <p className="text-sm text-esports-muted">
          Thứ 5 chia theo tổng điểm BXH. Chọn 10 người đã có điểm chính thức.
          {!validSelection && (
            <strong className="text-esports-gold">
              {" "}
              Hãy bỏ chọn người chưa có điểm.
            </strong>
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {lastMatchIds && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => onReplace(lastMatchIds.filter(available))}
          >
            Chọn từ trận trước
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={() => onReplace([])}
          disabled={selectedIds.length === 0}
        >
          Bỏ chọn
        </Button>
      </div>

      <fieldset>
        <legend className="sr-only">Chọn 10 thành viên</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ranked.map((member) => {
            const checked = selectedIds.includes(member.id);
            const disabled = !checked && (full || !available(member.id));
            return (
              <label
                key={member.id}
                className={cn(
                  "flex min-h-12 cursor-pointer touch-manipulation items-center gap-3 rounded-lg border px-3 py-2 transition-colors",
                  checked
                    ? "border-esports-accent bg-esports-accent/10"
                    : "border-esports-border bg-esports-surface",
                  disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-esports-accent"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onToggle(member.id)}
                />
                <span className="min-w-0 flex-1 break-words text-sm font-semibold">
                  {member.name}
                  {member.tag && (
                    <small className="ml-1 font-normal text-esports-muted">
                      #{member.tag}
                    </small>
                  )}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-esports-muted">
                  {scoreOnly ? (
                    available(member.id) ? (
                      <span className="font-bold text-esports-gold">
                        {formatPoints(member.score)}
                      </span>
                    ) : (
                      "Chưa có điểm"
                    )
                  ) : (
                    rankLabel(member)
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="sticky bottom-0 flex max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] items-center justify-between gap-3 border-t border-esports-border bg-esports-panel py-3">
        <p role="status" className="text-sm tabular-nums">
          Đã chọn {selectedIds.length}/{TEAM_PICK_SIZE}
        </p>
        <Button
          type="button"
          onClick={onSplit}
          disabled={selectedIds.length !== TEAM_PICK_SIZE || !validSelection}
        >
          Chia đội
        </Button>
      </div>
    </div>
  );
}
