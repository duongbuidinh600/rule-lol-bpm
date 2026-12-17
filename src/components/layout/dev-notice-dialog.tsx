"use client";

import * as React from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SESSION_KEY = "bpm-dev-notice-dismissed";

export function DevNoticeDialog() {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) !== "1") {
        setOpen(true);
      }
    } catch {
      // Ignore storage access restrictions in private contexts.
    }
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      try {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      } catch {
        // Ignore storage write restrictions.
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mb-1 inline-flex size-9 items-center justify-center rounded-lg border border-esports-violet/30 bg-esports-violet/15 text-esports-violet">
            <Info className="size-5" />
          </div>
          <DialogTitle>Thông báo</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2 pt-1 text-sm leading-relaxed text-esports-muted">
              <p>Hệ thống đang trong giai đoạn phát triển.</p>
              <p className="font-semibold text-esports-text">
                Mọi thắc mắc về thứ hạng chúng tôi không giải quyết
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={() => handleOpenChange(false)}>
            Đã hiểu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
