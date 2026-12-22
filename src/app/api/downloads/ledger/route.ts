import { readFile } from "node:fs/promises";
import path from "node:path";

const FILE_NAME = "lich-su-bang-xep-hang-lol.md";

export async function GET() {
  try {
    const content = await readFile(path.join(process.cwd(), FILE_NAME), "utf8");
    const encoded = encodeURIComponent(FILE_NAME);
    return new Response(content, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${FILE_NAME}"; filename*=UTF-8''${encoded}`,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Could not read ${FILE_NAME}:`, error);
      return new Response("Chưa tải được file. Vui lòng thử lại sau.", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return new Response("Không tìm thấy sổ lịch sử trận đấu.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
