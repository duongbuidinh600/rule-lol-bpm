"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAdminAuth } from "@/components/auth/admin-auth-provider";
import { formatVietnamDate } from "@/lib/domain/time";
import type { RankedMember } from "@/lib/domain/types";
import { startDraft } from "./lineup-draft";
import { LineupEditor } from "./lineup-editor";
import { PublishedLineup } from "./published-lineup";
import { useLineupDraft } from "./use-lineup-draft";
import { useTodayLineup } from "./use-today-lineup";

interface TeamSplitViewProps {
  /** Active Members, highest rank first. */
  ranked: RankedMember[];
  lastMatchIds: string[] | null;
}

export function TeamSplitView({ ranked, lastMatchIds }: TeamSplitViewProps) {
  const router = useRouter();
  const { authenticated } = useAdminAuth();
  const { snapshot, failed, endedDate, reload, accept } = useTodayLineup();
  const activeIds = React.useMemo(
    () => new Set(ranked.map((member) => member.id)),
    [ranked],
  );
  const [draft, setDraft] = useLineupDraft(activeIds);
  const editing = authenticated && draft?.open && snapshot;

  const openEditor = () => {
    if (!snapshot) return;
    // Ranks and Members may have changed since this page was opened.
    router.refresh();
    void reload();
    // A draft started without Members would replace the one saved earlier.
    if (ranked.length === 0) {
      toast.error("Chưa tải được danh sách thành viên. Hãy thử lại.");
      return;
    }
    setDraft(
      draft && draft.selectedIds.length > 0
        ? { ...draft, open: true }
        : startDraft(snapshot.lineup, snapshot.today, activeIds),
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Chia team
        </h1>
        <p className="mt-1 text-sm text-esports-muted">
          {snapshot
            ? `Đội hình ngày ${formatVietnamDate(snapshot.today)}`
            : "Đội hình thi đấu hôm nay"}
        </p>
      </div>

      {endedDate && !editing && (
        <p
          role="status"
          className="rounded-lg border border-esports-gold/50 bg-esports-gold/10 px-3 py-2 text-sm"
        >
          Đã sang ngày mới. Đội hình ngày {formatVietnamDate(endedDate)} không
          còn là đội hình hôm nay.
        </p>
      )}

      {editing ? (
        <LineupEditor
          ranked={ranked}
          lastMatchIds={lastMatchIds}
          draft={draft}
          snapshot={snapshot}
          onChange={setDraft}
          onSnapshot={accept}
          onReload={reload}
        />
      ) : (
        <PublishedLineup
          snapshot={snapshot}
          failed={failed}
          ranked={ranked}
          canEdit={authenticated}
          onEdit={openEditor}
          onRetry={() => void reload()}
        />
      )}
    </div>
  );
}
