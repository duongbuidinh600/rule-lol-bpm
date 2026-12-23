import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Member } from "@/lib/domain/types";

/** Links one Unassigned Account to the chosen Member. */
export function AssignForm({
  account,
  members,
  memberId,
  disabled,
  onChoose,
  onSubmit,
}: {
  account: string;
  members: Member[];
  /** Empty until the Admin chooses. */
  memberId: string;
  disabled: boolean;
  onChoose: (memberId: string) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
    >
      <strong className="min-w-0 flex-1 break-all text-sm">{account}</strong>
      <div className="flex gap-2">
        <Select value={memberId} onValueChange={onChoose}>
          <SelectTrigger
            aria-label={`Chọn người chơi cho ${account}`}
            className="w-full sm:w-56"
          >
            <SelectValue placeholder="Chọn người chơi" />
          </SelectTrigger>
          <SelectContent>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" disabled={disabled} aria-label={`Gán ${account}`}>
          Gán
        </Button>
      </div>
    </form>
  );
}
