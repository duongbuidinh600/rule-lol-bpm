import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MatchNotFound() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-esports-border bg-esports-panel px-5 py-12 text-center">
      <SearchX aria-hidden="true" className="size-8 text-esports-muted" />
      <h1 className="text-xl font-bold">Không tìm thấy trận</h1>
      <p className="text-sm text-esports-muted">Mã trận này không có trong sổ.</p>
      <Button asChild>
        <Link href="/lich-su">Về lịch sử trận</Link>
      </Button>
    </div>
  );
}
