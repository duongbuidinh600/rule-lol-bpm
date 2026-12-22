"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  draftOf,
  editRequest,
  rebaseDraft,
  type MemberDraft,
} from "@/components/members/member-directory-model";
import type { SaveMemberResult } from "@/components/members/players-api";
import type { Member } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

const CONFLICT_MESSAGE =
  "Danh sách vừa thay đổi. Dữ liệu mới nhất đã được tải, những ô bạn đã sửa được giữ nguyên. Kiểm tra rồi lưu lại.";

export interface MemberDraftOptions {
  member: Member;
  revision: number;
  hasOfficialRank: boolean;
  save: (input: UpdateMemberProfileInput) => Promise<SaveMemberResult>;
  onSaved: () => void;
}

/** The edit form of one Member, from the values it opened with to the save. */
export function useMemberDraft({
  member,
  revision,
  hasOfficialRank,
  save,
  onSaved,
}: MemberDraftOptions) {
  // The stored values the draft started from. Saving sends their revision.
  const [base, setBase] = React.useState(() => ({
    revision,
    draft: draftOf(member),
  }));
  const [draft, setDraft] = React.useState<MemberDraft>(base.draft);
  const [error, setError] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const request = editRequest(
      member.id,
      base.revision,
      draft,
      hasOfficialRank,
    );
    if (!request.ok) {
      setError(request.error);
      return;
    }
    setError(null);
    const result = await save(request.input);
    if (result.ok) {
      toast.success(`Đã lưu hồ sơ ${member.name}.`);
      onSaved();
      return;
    }

    const latest = result.roster?.members.find((item) => item.id === member.id);
    if (result.status !== 409 || !result.roster || !latest) {
      setError(result.error);
      return;
    }
    const stored = draftOf(latest);
    setDraft((typed) => rebaseDraft(typed, base.draft, stored));
    setBase({ revision: result.roster.revision, draft: stored });
    setConflict(true);
    setError(CONFLICT_MESSAGE);
  };

  const change = (fields: Partial<MemberDraft>) => {
    setDraft((current) => ({ ...current, ...fields }));
    setError(null);
  };

  const resetToStored = () => {
    setDraft(base.draft);
    setConflict(false);
    setError(null);
  };

  return {
    draft,
    /** The latest stored values, set after someone else changed the roster. */
    stored: conflict ? base.draft : null,
    error,
    change,
    resetToStored,
    submit,
  };
}
