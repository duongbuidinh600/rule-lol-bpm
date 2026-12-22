"use client";

import * as React from "react";
import { ArchivedProfiles } from "@/components/members/archived-profiles";
import { MemberCard } from "@/components/members/member-card";
import { MemberEditorDialog } from "@/components/members/member-editor-dialog";
import { UnassignedAccounts } from "@/components/members/unassigned-accounts";
import { useRoster } from "@/components/members/use-roster";
import type { Roster } from "@/lib/domain/types";

export function MemberDirectory({
  initialRoster,
  officialRanks,
}: {
  initialRoster: Roster;
  officialRanks: Record<string, number>;
}) {
  const { roster, saving, save, isAdmin } = useRoster(initialRoster);
  const [editingId, setEditingId] = React.useState<string | null>(null);

  const active = roster.members.filter((member) => !member.archived);
  const archived = roster.members.filter((member) => member.archived);
  const linkedCount = active.reduce(
    (total, member) => total + member.accounts.length,
    0,
  );
  const editing = active.find((member) => member.id === editingId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Danh sách người chơi
        </h1>
        <p className="mt-1 text-sm tabular-nums text-esports-muted">
          {active.length} người chơi · {linkedCount} Riot ID đã gán
        </p>
      </div>

      <UnassignedAccounts
        roster={roster}
        members={active}
        isAdmin={isAdmin}
        saving={saving}
        save={save}
      />

      {active.length === 0 ? (
        <p className="text-sm text-esports-muted">
          Chưa có danh sách người chơi nào được nạp.
        </p>
      ) : (
        <section
          aria-label="Người chơi trong nhóm"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {active.map((member) => (
            <MemberCard
              key={member.id}
              member={member}
              onEdit={isAdmin ? () => setEditingId(member.id) : undefined}
            />
          ))}
        </section>
      )}

      <ArchivedProfiles members={archived} />

      {editing && (
        <MemberEditorDialog
          key={editing.id}
          member={editing}
          revision={roster.revision}
          officialRank={officialRanks[editing.id]}
          open={isAdmin}
          saving={saving}
          save={save}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
