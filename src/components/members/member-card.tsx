import { Pencil } from "lucide-react";
import { RiotIcon } from "@/components/riot/riot-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatPoints, splitRiotId } from "@/lib/domain/format";
import type { Member, MemberRole } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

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
  rank,
  score,
  onEdit,
}: {
  member: Member;
  /** Absent until the Member has an Official Rank. */
  rank?: number;
  score?: number;
  /** Present only for a signed-in Admin. */
  onEdit?: () => void;
}) {
  return (
    <Card
      className={cn(
        "relative flex h-full min-w-0 flex-col items-center gap-2 border-t-4 p-3 text-center",
        rank === 1 ? "border-esports-accent" : rank && rank <= 3 ? "border-slate-400" : "border-esports-border",
      )}
    >
      {rank !== undefined && (
        <span className="absolute left-3 top-2 font-display text-2xl font-bold text-esports-muted">
          <span className="sr-only">Hạng </span>
          {rank}
        </span>
      )}
      <RiotIcon name={member.name} size={48} className="rounded-full font-display text-base text-esports-text" />
      <div className="min-w-0 max-w-full">
        <h2 className="break-words font-semibold leading-tight">{member.name}</h2>
        {member.tag && <p className="break-words text-sm text-esports-accent">#{member.tag}</p>}
      </div>
      {score !== undefined && (
        <p className={cn("font-display text-3xl font-bold leading-none tabular-nums", score < 0 ? "text-esports-loss" : "text-esports-gain")}>
          <span className="sr-only">Điểm BXH </span>
          {formatPoints(score)}
        </p>
      )}

      <ul aria-label={`Riot ID của ${member.name}`} className="max-w-full space-y-0.5 text-xs">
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
        <ul aria-label="Vị trí ưa thích" className="mt-auto flex flex-wrap justify-center gap-1">
          {member.roles.map((role) => (
            <li key={role}>
              <Badge variant="secondary">{ROLE_LABELS[role] ?? role}</Badge>
            </li>
          ))}
        </ul>
      )}
      {onEdit && (
        <Button
          id={editButtonId(member.id)}
          type="button"
          variant="secondary"
          size="sm"
          onClick={onEdit}
          aria-label={`Chỉnh sửa ${member.name}`}
          className={member.roles.length ? undefined : "mt-auto"}
        >
          <Pencil />
          Sửa
        </Button>
      )}
    </Card>
  );
}
