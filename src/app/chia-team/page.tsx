import type { Metadata } from "next";
import { Swords } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Chia team",
};

export default function TeamSplitPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Chia team
        </h1>
        <p className="mt-1 text-sm text-esports-muted">
          Đội hình thi đấu hôm nay theo suất 1·3·5·8·10 hoặc tùy chỉnh.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Swords className="size-5 text-esports-blue" />
            <CardTitle>Đội hình thi đấu</CardTitle>
          </div>
          <CardDescription>
            Công cụ chia đội và chốt đội hình trực tiếp đang được kết nối.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-esports-muted">
            Chưa có đội hình hôm nay.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
