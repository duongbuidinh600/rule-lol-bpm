"use client";

import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Placeholder Admin auth control rendered inside AppShell.
 * Ticket 03 enhances this component with live Supabase Auth sign-in/sign-out modal and session state.
 */
export function AdminNavControl() {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Đăng nhập quản trị"
      title="Đăng nhập quản trị"
      disabled
    >
      <LogIn className="size-4" />
    </Button>
  );
}
