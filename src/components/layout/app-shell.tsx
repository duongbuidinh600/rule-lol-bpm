"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  History,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { AdminAuthProvider } from "@/components/auth/admin-auth-provider";
import { AdminNavControl } from "@/components/layout/admin-nav-control";
import { RulesDialog } from "@/components/layout/rules-dialog";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Bảng xếp hạng", short: "Xếp hạng", icon: Trophy },
  { href: "/lich-su", label: "Lịch sử trận", short: "Lịch sử", icon: History },
  { href: "/chia-team", label: "Chia team", short: "Chia team", icon: Swords },
  { href: "/nguoi-choi", label: "Người chơi", short: "Người chơi", icon: Users },
] as const;

/** Across the top on wide screens, along the bottom edge on phones. */
function Navigation({ isActive, bottom = false }: { isActive: (href: string) => boolean; bottom?: boolean }) {
  return (
    <nav
      aria-label="Điều hướng chính"
      className={
        bottom
          ? "fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-esports-border bg-esports-panel pb-[env(safe-area-inset-bottom)] md:hidden"
          : "hidden h-full items-stretch gap-1 md:flex"
      }
    >
      {NAV_ITEMS.map(({ href, label, short, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(href) ? "page" : undefined}
          className={cn(
            "font-semibold transition-colors",
            bottom
              ? "flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]"
              : "flex items-center gap-1.5 border-b-2 border-transparent px-3 text-sm",
            isActive(href) ? "text-esports-accent" : "text-esports-muted hover:text-esports-text",
            isActive(href) && !bottom && "border-esports-accent",
          )}
        >
          <Icon aria-hidden="true" className={bottom ? "size-5" : "size-4"} />
          {bottom ? short : label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <AppShellLayout>{children}</AppShellLayout>
    </AdminAuthProvider>
  );
}

function AppShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    // Match and analysis pages belong to the history.
    if (href === "/lich-su" && /^\/(tran|phan-tich)\//.test(pathname)) return true;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex min-h-screen flex-col text-esports-text">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-esports-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-esports-bg"
      >
        Đến nội dung chính
      </a>

      <header className="sticky top-0 z-40 border-b border-esports-border bg-esports-bg">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex h-full items-center gap-6">
            <Link
              href="/"
              className="flex min-h-11 items-center font-display text-2xl font-bold tracking-tight"
              aria-label="BPM LoL, bảng xếp hạng"
            >
              BPM<span className="text-esports-accent">LOL</span>
            </Link>
            <Navigation isActive={isActive} />
          </div>

          <div className="flex items-center gap-2">
            <RulesDialog />
            <AdminNavControl />
          </div>
        </div>
      </header>

      <main
        id="content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 outline-none max-md:pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8"
      >
        {children}
      </main>

      <footer className="hidden border-t border-esports-border md:block">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-esports-muted sm:px-6">
          <span className="font-semibold text-esports-text">BPM LoL</span>
          <span>Custom 5v5 · Summoner&apos;s Rift</span>
        </div>
      </footer>

      <Navigation isActive={isActive} bottom />
      <Toaster />
    </div>
  );
}
