import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
};

/** An address the site has no page for. */
export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-esports-border bg-esports-panel px-5 py-12 text-center">
      <SearchX aria-hidden="true" className="size-8 text-esports-muted" />
      <h1 className="text-xl font-bold">Không tìm thấy trang</h1>
      <p className="text-sm text-esports-muted">Địa chỉ này không có trên site.</p>
      <Button asChild>
        <Link href="/">Về bảng xếp hạng</Link>
      </Button>
    </div>
  );
}
