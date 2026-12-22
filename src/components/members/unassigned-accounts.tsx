"use client";

import * as React from "react";
import { toast } from "sonner";
import { AssignForm } from "@/components/members/assign-form";
import { ErrorMessage } from "@/components/members/error-message";
import { editButtonId } from "@/components/members/member-card";
import { assignmentRequest } from "@/components/members/member-directory-model";
import type { SaveMemberResult } from "@/components/members/players-api";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Member, Roster } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

interface UnassignedAccountsProps {
  roster: Roster;
  members: Member[];
  isAdmin: boolean;
  saving: boolean;
  save: (input: UpdateMemberProfileInput) => Promise<SaveMemberResult>;
}

export function UnassignedAccounts({
  roster,
  members,
  isAdmin,
  saving,
  save,
}: UnassignedAccountsProps) {
  const [chosen, setChosen] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);

  // The message outlives the list, which another Admin may have emptied.
  const shownError = isAdmin ? error : null;
  if (roster.unassigned.length === 0 && !shownError) return null;

  const assign = async (account: string) => {
    const member = members.find((item) => item.id === chosen[account]);
    if (!member) {
      setError(`Chọn người chơi để gán ${account}.`);
      return;
    }
    setError(null);
    const result = await save(
      assignmentRequest(member, account, roster.revision),
    );
    if (result.ok) {
      toast.success(`Đã gán ${account} cho ${member.name}.`);
      document.getElementById(editButtonId(member.id))?.focus();
    } else if (result.status === 409) {
      setError(
        result.roster?.unassigned.includes(account)
          ? "Danh sách vừa thay đổi và đã được tải lại. Kiểm tra rồi bấm Gán lần nữa."
          : `Danh sách vừa thay đổi. ${account} không còn chờ gán.`,
      );
    } else {
      setError(result.error);
    }
  };

  return (
    <Card className="border-esports-gold/40">
      <CardHeader>
        <CardTitle>Tài khoản chờ gán</CardTitle>
        <CardDescription>
          Riot ID chưa thuộc về thành viên nào.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ErrorMessage message={shownError} />
        <ul className="divide-y divide-esports-border">
          {roster.unassigned.map((account) => (
            <li key={account} className="py-2 first:pt-0 last:pb-0">
              {isAdmin ? (
                <AssignForm
                  account={account}
                  members={members}
                  memberId={chosen[account] ?? ""}
                  disabled={saving}
                  onChoose={(memberId) => {
                    setChosen((current) => ({
                      ...current,
                      [account]: memberId,
                    }));
                    setError(null);
                  }}
                  onSubmit={() => assign(account)}
                />
              ) : (
                <span className="break-all text-sm">{account}</span>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
