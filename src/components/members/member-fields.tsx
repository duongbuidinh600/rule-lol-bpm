import type { MemberDraft } from "@/components/members/member-directory-model";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function MemberFields({
  draft,
  officialRank,
  disabled,
  onChange,
}: {
  draft: MemberDraft;
  officialRank: number | undefined;
  disabled: boolean;
  onChange: (change: Partial<MemberDraft>) => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="member-tag">Tag trong nhóm</Label>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-esports-muted">
            #
          </span>
          <Input
            id="member-tag"
            value={draft.tag}
            maxLength={33}
            autoComplete="off"
            disabled={disabled}
            onChange={(event) => onChange({ tag: event.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="member-accounts">Riot ID</Label>
        <Textarea
          id="member-accounts"
          rows={4}
          spellCheck={false}
          aria-describedby="member-accounts-help"
          value={draft.accounts}
          disabled={disabled}
          onChange={(event) => onChange({ accounts: event.target.value })}
        />
        <p id="member-accounts-help" className="text-xs text-esports-muted">
          Mỗi dòng một Riot ID dạng Tên#TAG. Tên đầu tiên hiển thị trên BXH.
        </p>
      </div>

      {officialRank === undefined ? (
        <div className="space-y-1.5">
          <Label htmlFor="member-estimated-rank">Hạng dự kiến</Label>
          <Input
            id="member-estimated-rank"
            inputMode="numeric"
            autoComplete="off"
            aria-describedby="member-estimated-rank-help"
            value={draft.estimatedRank}
            disabled={disabled}
            onChange={(event) =>
              onChange({ estimatedRank: event.target.value })
            }
          />
          <p
            id="member-estimated-rank-help"
            className="text-xs text-esports-muted"
          >
            Chỉ dùng để chia đội. Có thể để trống.
          </p>
        </div>
      ) : (
        <p className="text-sm text-esports-muted">
          Đã có hạng chính thức {officialRank} trên BXH nên không dùng hạng dự
          kiến.
        </p>
      )}
    </>
  );
}
