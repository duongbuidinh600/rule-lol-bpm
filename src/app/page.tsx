import { Trophy } from "lucide-react";
import { LegacyHashRedirect } from "@/components/layout/legacy-hash-redirect";
import { TeamFundCard } from "@/components/team-fund/team-fund-card";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <LegacyHashRedirect />
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Bảng xếp hạng
          </h1>
          <p className="mt-1 text-sm text-esports-muted">
            Custom 5v5 Summoner&apos;s Rift · BPM LoL
          </p>
        </div>
        <Badge variant="default">Đang phát triển</Badge>
      </section>

      <TeamFundCard />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Trophy className="size-5 text-esports-gold" />
            <CardTitle>Bảng xếp hạng chung</CardTitle>
          </div>
          <CardDescription>
            Dữ liệu bảng xếp hạng trực tiếp đang được kết nối từ Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-esports-muted">
            Chưa có dữ liệu trận đấu để hiển thị.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
