"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { buildLineupClipboardTable } from "@/lib/domain/team-split";
import type { DailyLineup, LineupClipboardTable } from "@/lib/domain/types";

const CONFIRMATION_MS = 2500;

/** Writes the rich table with its Markdown twin, or Markdown alone. */
async function writeClipboard(table: LineupClipboardTable): Promise<void> {
  if (navigator.clipboard.write && typeof ClipboardItem === "function") {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([table.html], { type: "text/html" }),
          "text/plain": new Blob([table.text], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      // Rich content is refused here. Plain text may still work.
    }
  }
  await navigator.clipboard.writeText(table.text);
}

export function CopyLineupButton({ lineup }: { lineup: DailyLineup }) {
  const [status, setStatus] = React.useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const textRef = React.useRef<HTMLTextAreaElement>(null);
  const table = buildLineupClipboardTable(
    lineup.blue.map((blue, index) => ({ blue, red: lineup.red[index] })),
  );

  React.useEffect(() => {
    if (status === "manual") {
      textRef.current?.focus();
      textRef.current?.select();
    }
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), CONFIRMATION_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    try {
      await writeClipboard(table);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={copy}>
          {status === "copied" ? <Check /> : <Copy />}
          Sao chép đội hình
        </Button>
        <span role="status" className="text-sm text-esports-gain">
          {status === "copied" ? "Đã sao chép đội hình" : ""}
        </span>
      </div>
      {status === "manual" && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-esports-muted">
            Bạn có thể sao chép thủ công từ ô bên dưới.
          </p>
          <Textarea
            ref={textRef}
            readOnly
            rows={7}
            value={table.text}
            aria-label="Đội hình để sao chép"
            className="whitespace-pre font-mono text-xs"
          />
        </div>
      )}
    </div>
  );
}
