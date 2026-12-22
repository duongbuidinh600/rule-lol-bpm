"use client";

import * as React from "react";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatVnd } from "@/lib/domain/validators";
import { FundEntryList } from "./fund-entry-list";
import { FundRecorder } from "./fund-recorder";
import { useTeamFund } from "./use-team-fund";

/** The Team Fund summary card. It opens the dialog with the whole ledger. */
export function TeamFundCard() {
  const store = useTeamFund();
  const { fund, failed, load } = store;
  const [open, setOpen] = React.useState(false);
  const saving = React.useRef(false);

  React.useEffect(() => {
    void load(false);
  }, [load]);

  const handleOpenChange = (next: boolean) => {
    if (saving.current) return;
    setOpen(next);
    if (next) void load(true);
  };

  const balance = failed
    ? "Chưa tải được"
    : fund
      ? formatVnd(fund.balance)
      : "Đang tải…";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="w-full cursor-pointer rounded-xl border border-esports-border bg-esports-panel p-5 text-left shadow-sm transition-colors hover:border-esports-violet/50"
        >
          <span className="flex items-center gap-2 text-sm text-esports-muted">
            <Wallet className="size-4 text-esports-gold" />
            Quỹ team
          </span>
          <span className="mt-2 block text-2xl font-bold break-words tabular-nums">
            {balance}
          </span>
          <span className="mt-1 block text-xs text-esports-muted">
            Xem lịch sử thu chi
          </span>
        </button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quỹ team</DialogTitle>
          <DialogDescription>
            Số dư và toàn bộ các khoản thu chi của nhóm, theo giờ Việt Nam.
          </DialogDescription>
        </DialogHeader>

        <div>
          <p className="text-xs text-esports-muted">Số dư hiện tại</p>
          <p
            aria-live="polite"
            className="text-3xl font-bold break-words tabular-nums"
          >
            {balance}
          </p>
        </div>

        <FundRecorder
          store={store}
          onBusyChange={(busy) => {
            saving.current = busy;
          }}
        />

        <section className="space-y-1">
          <h3 className="text-sm font-semibold">Lịch sử thu chi</h3>
          {failed ? (
            <div className="space-y-2">
              <p className="text-sm text-esports-muted">
                Chưa tải được lịch sử quỹ.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void load(true)}
              >
                Thử lại
              </Button>
            </div>
          ) : fund?.entries ? (
            <FundEntryList entries={fund.entries} />
          ) : (
            <p className="text-sm text-esports-muted">Đang tải lịch sử…</p>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
