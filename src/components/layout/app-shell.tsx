"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  History,
  Menu,
  Shield,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { AdminAuthProvider } from "@/components/auth/admin-auth-provider";
import { AdminNavControl } from "@/components/layout/admin-nav-control";
import { DevNoticeDialog } from "@/components/layout/dev-notice-dialog";
import { RulesDialog } from "@/components/layout/rules-dialog";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Bảng xếp hạng", icon: Trophy },
  { href: "/lich-su", label: "Lịch sử trận", icon: History },
  { href: "/chia-team", label: "Chia team", icon: Swords },
  { href: "/nguoi-choi", label: "Người chơi", icon: Users },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <AppShellLayout>{children}</AppShellLayout>
    </AdminAuthProvider>
  );
}

function AppShellLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="flex min-h-screen flex-col text-esports-text">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-esports-violet focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-esports-bg"
      >
        Đến nội dung chính
      </a>

      <header className="sticky top-0 z-40 border-b border-esports-border/80 bg-esports-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-esports-text transition-opacity hover:opacity-90"
              aria-label="BPM LoL, bảng xếp hạng"
            >
              <span className="flex size-8 items-center justify-center rounded-lg border border-esports-violet/40 bg-esports-violet/15 text-esports-violet">
                <Shield className="size-4" />
              </span>
              <span className="whitespace-nowrap">
                BPM <strong className="text-esports-violet">LoL</strong>
              </span>
            </Link>

            <nav
              aria-label="Điều hướng chính"
              className="hidden items-center gap-1 md:flex"
            >
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-esports-surface text-esports-text shadow-xs"
                        : "text-esports-muted hover:bg-esports-surface/60 hover:text-esports-text",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4",
                        active ? "text-esports-violet" : "text-esports-muted",
                      )}
                    />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <RulesDialog />
            <AdminNavControl />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={mobileMenuOpen ? "Đóng menu" : "Mở menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? (
                <X className="size-5" />
              ) : (
                <Menu className="size-5" />
              )}
            </Button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Điều hướng di động"
            className="border-t border-esports-border bg-esports-panel px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-esports-surface text-esports-text"
                        : "text-esports-muted hover:bg-esports-surface/60 hover:text-esports-text",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4",
                        active ? "text-esports-violet" : "text-esports-muted",
                      )}
                    />
                    {label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main
        id="content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8"
      >
        {children}
      </main>

      <footer className="border-t border-esports-border/70 bg-esports-panel/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-esports-muted sm:px-6">
          <span className="font-semibold text-esports-text">BPM LoL</span>
          <span>Custom 5v5 · Summoner&apos;s Rift</span>
        </div>
      </footer>

      <DevNoticeDialog />
      <Toaster />
    </div>
  );
}
