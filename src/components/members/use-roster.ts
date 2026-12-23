"use client";

import { SESSION_EXPIRED_MESSAGE } from "@/lib/client-messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAdminAuth } from "@/components/auth/admin-auth-provider";
import {
  fetchRoster,
  saveMember,
  type SaveMemberResult,
} from "@/components/members/players-api";
import type { Roster } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

/**
 * The roster on screen: the server-rendered one until the browser holds a newer
 * one. Every write goes through `save`.
 */
export function useRoster(initialRoster: Roster) {
  const router = useRouter();
  const { authenticated, refresh, openLoginDialog } = useAdminAuth();
  const [fetched, setFetched] = React.useState<Roster | null>(null);
  const [saving, setSaving] = React.useState(false);

  const roster =
    fetched && fetched.revision >= initialRoster.revision
      ? fetched
      : initialRoster;

  const accept = React.useCallback((next: Roster) => {
    setFetched((current) =>
      current && current.revision > next.revision ? current : next,
    );
  }, []);

  // The cached page can be a minute old, so an Admin starts from the stored roster.
  React.useEffect(() => {
    if (!authenticated) return;
    void fetchRoster().then((next) => {
      if (next) accept(next);
      else toast.error("Chưa tải được danh sách mới nhất.");
    });
  }, [authenticated, accept]);

  const save = async (
    input: UpdateMemberProfileInput,
  ): Promise<SaveMemberResult> => {
    setSaving(true);
    const result = await saveMember(input);
    setSaving(false);

    if (result.roster) {
      accept(result.roster);
      // Official Ranks are resolved on the server from the roster.
      router.refresh();
    }
    if (!result.ok && result.status === 401) {
      toast.error(SESSION_EXPIRED_MESSAGE);
      await refresh();
      openLoginDialog();
    }
    return result;
  };

  return { roster, saving, save, isAdmin: authenticated };
}
