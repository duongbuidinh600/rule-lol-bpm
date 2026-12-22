"use client";

import * as React from "react";
import { AlertCircle, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAdminAuth } from "@/components/auth/admin-auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FundEntryKind } from "@/lib/domain/types";
import { formatVnd } from "@/lib/domain/validators";
import { EMPTY_FUND_DRAFT, type FundDraft, parseFundDraft } from "./fund-draft";
import { saveFundEntry } from "./save-fund-entry";
import type { TeamFundStore } from "./use-team-fund";

const KINDS: ReadonlyArray<{ value: FundEntryKind; label: string }> = [
  { value: "income", label: "Thu" },
  { value: "expense", label: "Chi" },
  { value: "balance", label: "Đặt số dư" },
];

/**
 * The Admin form of the Team Fund dialog. It stays mounted while signed out, so
 * that an expired session does not lose what was typed.
 */
export function FundRecorder({
  store,
  onBusyChange,
}: {
  store: TeamFundStore;
  onBusyChange: (busy: boolean) => void;
}) {
  const { authenticated, openLoginDialog, refresh } = useAdminAuth();
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<FundDraft>(EMPTY_FUND_DRAFT);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const { fund, load, showSaved } = store;

  const change = (patch: Partial<FundDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const close = () => {
    setOpen(false);
    setDraft(EMPTY_FUND_DRAFT);
    setError(null);
  };

  const setBusy = (busy: boolean) => {
    setSubmitting(busy);
    onBusyChange(busy);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !fund) return;
    const parsed = parseFundDraft(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    setBusy(true);
    setError(null);
    // The revision of the balance on screen: a newer write is refused.
    const outcome = await saveFundEntry({
      ...parsed.entry,
      revision: fund.revision,
    });

    if (outcome.status === "saved") {
      showSaved(outcome.fund);
      close();
      toast.success("Đã ghi khoản thu chi.");
      void load(true);
    } else if (outcome.status === "conflict") {
      const latest = await load(true);
      setError(
        latest
          ? `${outcome.error} Số dư hiện tại: ${formatVnd(latest.balance)}.`
          : outcome.error,
      );
    } else {
      setError(outcome.error);
      if (outcome.status === "signed-out") await refresh();
    }
    setBusy(false);
  };

  const alert = error && (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-esports-red/40 bg-esports-red/10 px-3 py-2.5 text-sm text-esports-red"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{error}</span>
    </div>
  );

  if (!authenticated) {
    // Only an Admin whose session ended while writing sees anything here.
    if (!open || !error) return null;
    return (
      <div className="space-y-2">
        {alert}
        <Button type="button" size="sm" onClick={openLoginDialog}>
          Đăng nhập lại
        </Button>
      </div>
    );
  }

  if (!open) {
    if (!fund?.entries) return null;
    return (
      <Button type="button" className="w-full" onClick={() => setOpen(true)}>
        <Plus />
        Ghi thu chi
      </Button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Ghi thu chi"
      className="space-y-3 rounded-lg border border-esports-border bg-esports-bg/40 p-4"
    >
      <fieldset className="grid grid-cols-3 gap-2" disabled={submitting}>
        <legend className="sr-only">Loại khoản</legend>
        {KINDS.map(({ value, label }) => (
          <label
            key={value}
            className="flex cursor-pointer items-center justify-center rounded-lg border border-esports-border px-2 py-2 text-sm font-medium text-esports-muted has-checked:border-esports-violet has-checked:bg-esports-violet/15 has-checked:text-esports-text has-focus-visible:ring-2 has-focus-visible:ring-esports-violet"
          >
            <input
              type="radio"
              name="fund-kind"
              value={value}
              checked={draft.kind === value}
              onChange={() => change({ kind: value })}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="fund-amount">
          {draft.kind === "balance" ? "Số dư mới (VNĐ)" : "Số tiền (VNĐ)"}
        </Label>
        <Input
          id="fund-amount"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          maxLength={21}
          placeholder="500.000"
          value={draft.amount}
          onChange={(event) => change({ amount: event.target.value })}
          disabled={submitting}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="fund-reason">Lý do</Label>
        <Input
          id="fund-reason"
          autoComplete="off"
          maxLength={200}
          value={draft.reason}
          onChange={(event) => change({ reason: event.target.value })}
          disabled={submitting}
        />
      </div>

      {alert}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={close}
          disabled={submitting}
        >
          Hủy
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting && <Loader2 className="animate-spin" />}
          Lưu
        </Button>
      </div>
    </form>
  );
}
