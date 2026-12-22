"use client";

import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { Member } from "@/lib/domain/types";

export function ArchivedProfiles({ members }: { members: Member[] }) {
  if (members.length === 0) return null;
  return (
    <Card>
      <Collapsible>
        <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl p-4 text-left text-sm font-semibold">
          Hồ sơ cũ đã thay thế ({members.length})
          <ChevronDown className="size-4 shrink-0 text-esports-muted transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="space-y-1 px-4 pb-4 text-sm text-esports-muted">
            {members.map((member) => (
              <li key={member.id}>{member.name}</li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
