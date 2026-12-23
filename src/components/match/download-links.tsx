import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LEDGER_DOWNLOAD, RULES_DOWNLOAD } from "@/lib/downloads";

export function DownloadLinks() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" asChild>
        <a href={RULES_DOWNLOAD.href} download={RULES_DOWNLOAD.fileName}>
          <Download />
          {RULES_DOWNLOAD.label}
        </a>
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={LEDGER_DOWNLOAD.href} download={LEDGER_DOWNLOAD.fileName}>
          <Download />
          {LEDGER_DOWNLOAD.label}
        </a>
      </Button>
    </div>
  );
}
