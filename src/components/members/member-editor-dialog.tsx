"use client";

import { Loader2 } from "lucide-react";
import { ErrorMessage } from "@/components/members/error-message";
import { editButtonId } from "@/components/members/member-card";
import { MemberFields } from "@/components/members/member-fields";
import type { SaveMemberResult } from "@/components/members/players-api";
import { StoredValues } from "@/components/members/stored-values";
import { useMemberDraft } from "@/components/members/use-member-draft";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Member } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

interface MemberEditorDialogProps {
  member: Member;
  revision: number;
  officialRank: number | undefined;
  /** False while the Admin has to sign in again; what was typed is kept. */
  open: boolean;
  saving: boolean;
  save: (input: UpdateMemberProfileInput) => Promise<SaveMemberResult>;
  onClose: () => void;
}

export function MemberEditorDialog({
  member,
  revision,
  officialRank,
  open,
  saving,
  save,
  onClose,
}: MemberEditorDialogProps) {
  const form = useMemberDraft({
    member,
    revision,
    hasOfficialRank: officialRank !== undefined,
    save,
    onSaved: onClose,
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(editButtonId(member.id))?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="break-words">{member.name}</DialogTitle>
          <DialogDescription>
            Chỉnh tag trong nhóm, Riot ID và hạng dự kiến.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.submit} className="space-y-4" noValidate>
          <ErrorMessage
            message={form.error}
            className="rounded-lg border border-esports-red/40 bg-esports-red/10 px-3 py-2"
          />
          {form.stored && (
            <StoredValues
              stored={form.stored}
              showEstimatedRank={officialRank === undefined}
              onUse={form.resetToStored}
            />
          )}

          <MemberFields
            draft={form.draft}
            officialRank={officialRank}
            disabled={saving}
            onChange={form.change}
          />

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Lưu hồ sơ
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
