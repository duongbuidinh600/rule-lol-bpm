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
  officialScores,
}: {
  initialRoster: Roster;
  officialRanks: Record<string, number>;
  officialScores: Record<string, number>;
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
  const ranked = active
    .filter((member) => officialRanks[member.id] !== undefined)
    .sort((a, b) => officialRanks[a.id] - officialRanks[b.id]);
  const unranked = active.filter((member) => officialRanks[member.id] === undefined);

  const grid = (label: string, members: typeof active) => (
    <ul aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {members.map((member) => (
        <li key={member.id} className="min-w-0">
          <MemberCard
            member={member}
            rank={officialRanks[member.id]}
            score={officialScores[member.id]}
            onEdit={isAdmin ? () => setEditingId(member.id) : undefined}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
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
        <div className="space-y-4">
          {ranked.length > 0 && grid("Người chơi theo hạng", ranked)}
          {unranked.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-display text-xl font-bold uppercase">
                Chưa xếp hạng · {unranked.length}
              </h2>
              {grid("Người chơi chưa xếp hạng", unranked)}
            </section>
          )}
        </div>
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
