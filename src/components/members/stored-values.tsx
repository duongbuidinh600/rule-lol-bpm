import type { MemberDraft } from "@/components/members/member-directory-model";
import { Button } from "@/components/ui/button";
import { MISSING_VALUE } from "@/lib/domain/format";

/** What is stored now, shown after someone else changed the roster. */
export function StoredValues({
  stored,
  showEstimatedRank,
  onUse,
}: {
  stored: MemberDraft;
  showEstimatedRank: boolean;
  onUse: () => void;
}) {
  return (
    <section
      aria-label="Dữ liệu đang lưu"
      className="space-y-2 rounded-lg border border-esports-border bg-esports-surface px-3 py-2 text-sm"
    >
      <h3 className="font-semibold">Dữ liệu đang lưu</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-esports-muted">Tag</dt>
        <dd className="break-all">
          {stored.tag ? `#${stored.tag}` : MISSING_VALUE}
        </dd>
        <dt className="text-esports-muted">Riot ID</dt>
        <dd className="whitespace-pre-line break-all">
          {stored.accounts || MISSING_VALUE}
        </dd>
        {showEstimatedRank && (
          <>
            <dt className="text-esports-muted">Hạng dự kiến</dt>
            <dd>{stored.estimatedRank || MISSING_VALUE}</dd>
          </>
        )}
      </dl>
      <Button type="button" variant="outline" size="sm" onClick={onUse}>
        Dùng dữ liệu đang lưu
      </Button>
    </section>
  );
}
