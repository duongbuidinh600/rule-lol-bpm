"use client";

import * as React from "react";
import {
  AlertCircle,
  Loader2,
  LogOut,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useAdminAuth } from "@/components/auth/admin-auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminNavControl() {
  const {
    authenticated,
    admin,
    loading,
    loginDialogOpen,
    setLoginDialogOpen,
    openLoginDialog,
    signIn,
    signOut,
  } = useAdminAuth();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const handleOpenChange = (open: boolean) => {
    if (submitting) return;
    setLoginDialogOpen(open);
    if (!open) {
      setPassword("");
      setError(null);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Nhập email và mật khẩu quản trị.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const result = await signIn(trimmedEmail, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setPassword("");
    setError(null);
    toast.success("Đã đăng nhập quản trị.", {
      description: result.admin.email,
    });
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Đã đăng xuất quản trị.");
  };

  return (
    <>
      {authenticated && admin ? (
        <div className="flex items-center gap-1.5">
          <Badge
            variant="default"
            title={admin.email}
            className="hidden h-8 max-w-44 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium sm:inline-flex"
          >
            <ShieldCheck className="size-3.5 shrink-0" />
            <span className="truncate">{admin.email}</span>
          </Badge>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-label="Đăng xuất quản trị"
            title={`Đăng xuất (${admin.email})`}
            className="gap-1.5 border-esports-violet/40"
          >
            {signingOut ? (
              <Loader2 className="size-3.5 animate-spin text-esports-violet" />
            ) : (
              <LogOut className="size-3.5 text-esports-violet" />
            )}
            <span className="hidden sm:inline">Đăng xuất</span>
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openLoginDialog}
          disabled={loading}
          aria-label="Đăng nhập quản trị"
          title="Đăng nhập quản trị"
          className="gap-1.5 border-esports-border/80 text-esports-muted hover:border-esports-violet/50 hover:text-esports-text"
        >
          <Shield className="size-3.5 text-esports-violet" />
          <span className="hidden sm:inline">Quản trị</span>
        </Button>
      )}

      <Dialog open={loginDialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-esports-violet" />
              <span>Đăng nhập quản trị</span>
            </DialogTitle>
            <DialogDescription>
              Dùng tài khoản quản trị BPM LoL để chỉnh sửa thành viên, chốt đội
              hình ngày và ghi nhận quỹ nhóm.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-esports-red/40 bg-esports-red/10 px-3 py-2.5 text-sm text-esports-red"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="admin-login-email">Email quản trị</Label>
              <Input
                id="admin-login-email"
                name="email"
                type="email"
                autoComplete="email"
                autoFocus
                required
                placeholder="admin@bpm.lol"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError(null);
                }}
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-login-password">Mật khẩu</Label>
              <Input
                id="admin-login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="Nhập mật khẩu"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError(null);
                }}
                disabled={submitting}
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleOpenChange(false)}
                disabled={submitting}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting} className="gap-1.5">
                {submitting && <Loader2 className="size-4 animate-spin" />}
                <span>{submitting ? "Đang đăng nhập..." : "Đăng nhập"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
