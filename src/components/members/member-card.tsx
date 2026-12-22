import { Pencil } from "lucide-react";
import { RiotIcon } from "@/components/riot/riot-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { splitRiotId } from "@/lib/domain/format";
import type { Member, MemberRole } from "@/lib/domain/types";

const ROLE_LABELS: Record<MemberRole, string> = {
  TOP: "Top",
  JUNGLE: "Rừng",
  MID: "Mid",
  ADC: "ADC",
  SUPPORT: "Support",
};

export function editButtonId(memberId: string): string {
  return `edit-member-${memberId}`;
}

export function MemberCard({
  member,
  onEdit,
}: {
  member: Member;
  /** Present only for a signed-in Admin. */
  onEdit?: () => void;
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <RiotIcon name={member.name} size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold leading-tight">
            {member.name}
          </h2>
          {member.tag && (
            <p className="break-words text-sm text-esports-violet">
              #{member.tag}
            </p>
          )}
        </div>
        {onEdit && (
          <Button
            id={editButtonId(member.id)}
            type="button"
            variant="secondary"
            size="sm"
            onClick={onEdit}
            aria-label={`Chỉnh sửa ${member.name}`}
          >
            <Pencil />
            Sửa
          </Button>
        )}
      </div>

      <ul aria-label={`Riot ID của ${member.name}`} className="space-y-1 text-sm">
        {member.accounts.length === 0 && (
          <li className="text-esports-muted">Chưa gắn Riot ID</li>
        )}
        {member.accounts.map((account) => {
          const { main, tag } = splitRiotId(account);
          return (
            <li key={account} className="break-all">
              {main}
              <span className="text-esports-muted">{tag}</span>
            </li>
          );
        })}
      </ul>

      {member.roles.length > 0 && (
        <ul aria-label="Vị trí ưa thích" className="mt-auto flex flex-wrap gap-1.5">
          {member.roles.map((role) => (
            <li key={role}>
              <Badge variant="secondary">{ROLE_LABELS[role] ?? role}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
