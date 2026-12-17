"use client";

import * as React from "react";

export interface AdminIdentity {
  userId: string;
  email: string;
}

export type AdminSignInResult =
  | { ok: true; admin: AdminIdentity }
  | { ok: false; error: string };

export type AdminSignOutResult =
  | { ok: true }
  | { ok: false; error: string };

export interface AdminAuthContextValue {
  authenticated: boolean;
  admin: AdminIdentity | null;
  loading: boolean;
  loginDialogOpen: boolean;
  setLoginDialogOpen: (open: boolean) => void;
  openLoginDialog: () => void;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<AdminSignInResult>;
  signOut: () => Promise<AdminSignOutResult>;
}

interface SessionResponseBody {
  authenticated?: boolean;
  admin?: AdminIdentity | null;
  error?: string;
}

const AdminAuthContext = React.createContext<AdminAuthContextValue | null>(
  null,
);

export function AdminAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [authenticated, setAuthenticated] = React.useState(false);
  const [admin, setAdmin] = React.useState<AdminIdentity | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loginDialogOpen, setLoginDialogOpen] = React.useState(false);

  const requestSeqRef = React.useRef(0);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = React.useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const response = await fetch("/api/admin/session", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await response
        .json()
        .catch(() => null)) as SessionResponseBody | null;

      if (!mountedRef.current || seq !== requestSeqRef.current) return;

      if (response.ok && data?.authenticated && data.admin) {
        setAuthenticated(true);
        setAdmin(data.admin);
      } else {
        setAuthenticated(false);
        setAdmin(null);
      }
    } catch {
      if (!mountedRef.current || seq !== requestSeqRef.current) return;
      setAuthenticated(false);
      setAdmin(null);
    } finally {
      if (mountedRef.current && seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const signIn = React.useCallback(
    async (email: string, password: string): Promise<AdminSignInResult> => {
      const seq = ++requestSeqRef.current;
      try {
        const response = await fetch("/api/admin/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          credentials: "same-origin",
          body: JSON.stringify({ email, password }),
        });
        const data = (await response
          .json()
          .catch(() => null)) as SessionResponseBody | null;

        if (!response.ok || !data?.authenticated || !data.admin) {
          return {
            ok: false,
            error: data?.error || "Không thể đăng nhập quản trị.",
          };
        }

        if (mountedRef.current && seq === requestSeqRef.current) {
          setAuthenticated(true);
          setAdmin(data.admin);
          setLoading(false);
          setLoginDialogOpen(false);
        }
        return { ok: true, admin: data.admin };
      } catch {
        return {
          ok: false,
          error: "Không thể kết nối máy chủ. Vui lòng thử lại.",
        };
      }
    },
    [],
  );

  const signOut = React.useCallback(async (): Promise<AdminSignOutResult> => {
    const seq = ++requestSeqRef.current;
    try {
      const response = await fetch("/api/admin/session", {
        method: "DELETE",
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = (await response
        .json()
        .catch(() => null)) as SessionResponseBody | null;

      if (!response.ok) {
        return {
          ok: false,
          error: data?.error || "Không thể đăng xuất quản trị.",
        };
      }

      if (mountedRef.current && seq === requestSeqRef.current) {
        setAuthenticated(false);
        setAdmin(null);
        setLoading(false);
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: "Không thể kết nối máy chủ. Vui lòng thử lại.",
      };
    }
  }, []);

  const openLoginDialog = React.useCallback(() => {
    setLoginDialogOpen(true);
  }, []);

  const value = React.useMemo<AdminAuthContextValue>(
    () => ({
      authenticated,
      admin,
      loading,
      loginDialogOpen,
      setLoginDialogOpen,
      openLoginDialog,
      refresh,
      signIn,
      signOut,
    }),
    [
      authenticated,
      admin,
      loading,
      loginDialogOpen,
      openLoginDialog,
      refresh,
      signIn,
      signOut,
    ],
  );

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const context = React.useContext(AdminAuthContext);
  if (!context) {
    throw new Error("useAdminAuth must be used within AdminAuthProvider.");
  }
  return context;
}
