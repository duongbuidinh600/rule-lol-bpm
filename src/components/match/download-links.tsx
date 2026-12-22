import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DownloadLinks() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" asChild>
        <a href="/api/downloads/rules" download="luat-cham-diem-lol.md">
          <Download />
          Tải luật chấm điểm
        </a>
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href="/api/downloads/ledger" download="lich-su-bang-xep-hang-lol.md">
          <Download />
          Tải sổ trận Markdown
        </a>
      </Button>
    </div>
  );
}
