import type { Metadata } from "next";
import { History } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Lịch sử trận",
};

export default function MatchHistoryPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Lịch sử trận
        </h1>
        <p className="mt-1 text-sm text-esports-muted">
          Các buổi đấu custom 5v5 theo ngày (giờ Việt Nam).
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="size-5 text-esports-violet" />
            <CardTitle>Sổ lịch sử buổi đấu</CardTitle>
          </div>
          <CardDescription>
            Danh sách trận đấu và tổng kết điểm buổi đang được kết nối.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-esports-muted">
            Chưa có buổi đấu nào được nạp.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
