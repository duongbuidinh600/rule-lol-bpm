"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useAdminAuth } from "@/components/auth/admin-auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isThursday } from "@/lib/domain/score-split";
import { ScoreLineup } from "./score-lineup";
import { formatVietnamDate } from "@/lib/domain/time";
import type { RankedMember } from "@/lib/domain/types";
import {
  confirmationRequest,
  splitTeams,
  staleReason,
  swapMembers,
  toggleMember,
  type LineupDraft,
  type TeamSplit,
} from "./lineup-draft";
import { confirmLineup, type TodayLineup } from "./lineups-api";
import { MemberPicker } from "./member-picker";
import { StaleNotice } from "./stale-notice";
import { SwapBoard } from "./swap-board";

interface LineupEditorProps {
  ranked: RankedMember[];
  lastMatchIds: string[] | null;
  draft: LineupDraft;
  snapshot: TodayLineup;
  onChange: (draft: LineupDraft | null) => void;
  onSnapshot: (snapshot: TodayLineup) => void;
  onReload: () => Promise<void>;
}

/** Sends the draft and keeps the page in step with whatever the server says. */
function useConfirm({
  ranked,
  draft,
  snapshot,
  onChange,
  onSnapshot,
  onReload,
}: LineupEditorProps) {
  const router = useRouter();
  const { refresh, openLoginDialog } = useAdminAuth();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const confirm = async () => {
    const request = confirmationRequest(ranked, draft, snapshot.tuesdayIds);
    if (!request || saving) return;
    setSaving(true);
    setError(null);
    const result = await confirmLineup(request);
    setSaving(false);
    if (result.ok) {
      onSnapshot(result.snapshot);
      onChange(null);
      toast.success(
        `Đã chốt đội hình ngày ${formatVietnamDate(result.snapshot.today)}.`,
      );
      return;
    }
    setError(result.error);
    if (result.snapshot) onSnapshot(result.snapshot);
    else void onReload();
    // A rejected Member means the roster on this page is out of date.
    if (result.status === 400) router.refresh();
    if (result.status === 401 || result.status === 403) {
      toast.error(result.error);
      void refresh();
      openLoginDialog();
    }
  };

  return { confirm, saving, error, clearError: () => setError(null) };
}

function ArrangeStep({
  teams,
  date,
  saving,
  onSwap,
  onBack,
  onReset,
  onConfirm,
}: {
  teams: TeamSplit;
  date: string;
  saving: boolean;
  onSwap: (firstId: string, secondId: string) => void;
  onBack: () => void;
  onReset: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-4">
      {teams.balance ? (
        <ScoreLineup
          balance={teams.balance}
          blue={teams.blue.map((m) => m.name)}
          red={teams.red.map((m) => m.name)}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {teams.mode === "slots" ? (
              <Badge variant="secondary">
                Theo suất {teams.blueSlots?.join("·")}
              </Badge>
            ) : (
              <>
                <Badge>Tùy chỉnh (đã đổi người)</Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  disabled={saving}
                >
                  Về chia theo suất
                </Button>
              </>
            )}
          </div>
          <SwapBoard teams={teams} disabled={saving} onSwap={onSwap} />
        </>
      )}
      <div className="flex flex-col-reverse gap-2 border-t border-esports-border pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          disabled={saving}
        >
          Chọn lại người
        </Button>
        <Button type="button" onClick={onConfirm} disabled={saving}>
          {saving
            ? "Đang chốt…"
            : `Chốt đội hình ngày ${formatVietnamDate(date)}`}
        </Button>
      </div>
    </div>
  );
}

export function LineupEditor(props: LineupEditorProps) {
  const { ranked, lastMatchIds, draft, snapshot, onChange } = props;
  const { confirm, saving, error, clearError } = useConfirm(props);
  const current = {
    date: snapshot.today,
    revision: snapshot.lineup?.revision ?? 0,
  };
  // While saving, a new revision is most likely this page's own.
  const stale = saving ? null : staleReason(draft.seen, current);
  const teams =
    draft.step === "arrange"
      ? splitTeams(ranked, draft, snapshot.tuesdayIds)
      : null;

  const resume = () => {
    clearError();
    onChange({
      ...draft,
      seen: current,
      step: stale === "new-day" ? "pick" : draft.step,
      blueIds: stale === "new-day" ? null : draft.blueIds,
    });
  };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle>
          Chia đội ngày {formatVietnamDate(draft.seen.date)}
        </CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange({ ...draft, open: false })}
          disabled={saving}
        >
          <ArrowLeft />
          Về đội hình thi đấu
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {stale && (
          <StaleNotice
            reason={stale}
            seenDate={draft.seen.date}
            snapshot={snapshot}
            onContinue={resume}
            onDiscard={() => onChange(null)}
          />
        )}
        {error && !stale && (
          <p role="alert" className="text-sm text-esports-red">
            {error}
          </p>
        )}
        {!stale &&
          (teams ? (
            <ArrangeStep
              teams={teams}
              date={draft.seen.date}
              saving={saving}
              onSwap={(first, second) =>
                onChange(swapMembers(ranked, draft, first, second))
              }
              onBack={() => onChange({ ...draft, step: "pick" })}
              onReset={() => onChange({ ...draft, blueIds: null })}
              onConfirm={confirm}
            />
          ) : (
            <MemberPicker
              scoreOnly={isThursday(snapshot.today)}
              ranked={ranked}
              selectedIds={draft.selectedIds}
              lastMatchIds={lastMatchIds}
              onToggle={(id) => onChange(toggleMember(draft, id))}
              onReplace={(selectedIds) =>
                onChange({ ...draft, selectedIds, blueIds: null })
              }
              onSplit={() => onChange({ ...draft, step: "arrange" })}
            />
          ))}
      </CardContent>
    </Card>
  );
}
