import type { Metadata } from "next";
import { Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Danh sách người chơi",
};

export default function PlayersDirectoryPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Danh sách người chơi
        </h1>
        <p className="mt-1 text-sm text-esports-muted">
          Hồ sơ thành viên, tag trong nhóm và các Riot ID đã gắn.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Users className="size-5 text-esports-violet" />
            <CardTitle>Thành viên nhóm</CardTitle>
          </div>
          <CardDescription>
            Danh bạ người chơi và công cụ quản trị hồ sơ đang được kết nối.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-esports-muted">
            Chưa có danh sách người chơi nào được nạp.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
