# BPM LoL

Website của nhóm custom LoL 5v5: bảng xếp hạng, lịch sử trận, phân tích buổi đấu, chia team, hồ sơ người chơi và quỹ team.
Repository này có bản site mới (Next.js, dữ liệu trên Supabase, chạy trên Vercel).

Tài liệu này dành cho Admin: người chạy site và nhập trận đấu.

## Website cũ vẫn còn đây

Website cũ (`site-bxh-lol/`, Docker, Jenkins) **vẫn nằm trong repository và vẫn chạy như trước cho đến khi chuyển hẳn sang site mới**.
Đừng xóa hay sửa các phần đó. Lưu ý: đẩy code lên nhánh `main` vẫn kích hoạt Jenkins deploy website cũ.

## Máy cần có

- [Node.js](https://nodejs.org) 22 trở lên
- Git, và một bản clone của repository này
- Chạy trong thư mục gốc của repository: `npm ci` (một lần, và mỗi khi code có thay đổi thư viện)

## Cài đặt Supabase và Vercel (làm một lần)

Chạy script hướng dẫn. Script mở từng trang cần bấm, hỏi từng giá trị và lưu vào `.env.local`:

```bash
bash scripts/setup-cloud.sh
```

Script gồm 10 bước: tạo project Supabase (gói Free, Singapore), lấy khóa, tạo bảng, tắt đăng ký công khai, tạo tài khoản Admin, kiểm tra project, đưa dữ liệu vào, deploy lên Vercel (gói miễn phí), đặt giới hạn số lần gọi trên Vercel Firewall, và nối máy bạn với site.
Dừng lúc nào cũng được rồi chạy lại. Trên Windows, chạy trong WSL hoặc Git Bash (chưa được thử).

`.env.local` chứa khóa bí mật: không commit, không gửi cho ai. Các biến được mô tả trong [`.env.example`](.env.example):

| Biến | Dùng để | Đặt ở đâu |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Địa chỉ project Supabase | Máy và Vercel |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Khóa công khai (Publishable hoặc `anon`) | Máy và Vercel |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa bí mật (Secret hoặc `service_role`) | Máy và Vercel |
| `CRON_SECRET` | Mật khẩu để làm mới trang | Máy và Vercel, cùng một giá trị |
| `SITE_URL` | Địa chỉ site đang chạy | Chỉ trên máy |

Đổi biến trên Vercel xong phải deploy lại thì site mới nhận.

### Dữ liệu chỉ có trên máy chạy website cũ

Quỹ team thật và các đội hình cũ nằm trong thư mục `site-bxh-lol/.local` của máy đó (không có trong Git). Cả hai file đều không bắt buộc:

- `site-bxh-lol/.local/team-fund.json`: quỹ team
- `site-bxh-lol/.local/lineups.json`: đội hình các ngày

Script cài đặt hỏi đường dẫn thư mục này. Nhập tay thì dùng:

```bash
npm run seed -- --fund /đường/dẫn/team-fund.json --lineups /đường/dẫn/lineups.json --dry-run
npm run seed -- --fund /đường/dẫn/team-fund.json --lineups /đường/dẫn/lineups.json
```

Nếu đã sửa hồ sơ người chơi trên máy cũ, thêm `--players /đường/dẫn/site-bxh-lol/dist/players.json` (file của máy đó).

**Nhập quỹ cũ trước khi ghi khoản thu chi nào trên site mới.** Khi site mới đã có khoản riêng thì quỹ cũ không nhập vào được nữa.

## Sau mỗi buổi đấu: nhập trận

Sổ `lich-su-bang-xep-hang-lol.md` là lịch sử trận đầy đủ; database được làm cho giống đúng sổ đó.

1. Ghi các trận mới vào sổ theo [luật chấm điểm](luat-cham-diem-lol.md).
2. Chạy thử, không ghi gì:

   ```bash
   npm run import-history -- --dry-run
   ```

   Lệnh báo lỗi nếu sổ thiếu hoặc sai. Mỗi trận hiện một dòng.
   Lúc chạy thử, `players=10/10` được đối chiếu với danh sách người chơi có trong repository, không phải database: người mới thêm trên site có thể bị tính thiếu. Lệnh nhập thật đối chiếu với database.
3. Nhập thật:

   ```bash
   npm run import-history
   ```

   Ở bước này, người không khớp với hồ sơ nào trên database vẫn được lưu theo tên trong sổ. Thêm Riot ID cho họ ở trang «Người chơi» rồi chạy lại lệnh.
4. Commit và push sổ, để nút tải sổ trên site có bản mới:
   - Deploy qua GitHub: push lên nhánh mà Vercel dùng làm Production Branch.
   - Deploy không qua GitHub: `npx vercel@69 deploy --prod`.

Nếu bạn **cố ý** bỏ một trận khỏi sổ, lệnh import sẽ từ chối cho đến khi bạn thêm `--allow-removal`:

```bash
npm run import-history -- --allow-removal
```

### Thêm bài phân tích buổi đấu

Mỗi buổi là một file `session-reviews/<ngày>.json`, ví dụ `session-reviews/2026-12-24.json`:

```json
{
  "date": "2026-12-24",
  "overview": ["Đội Xanh thắng cả hai trận nhờ kiểm soát Rồng."],
  "players": {
    "duongdayroyy#1838": {
      "title": "Giữ nhịp tốt",
      "summary": "Tham gia phần lớn các pha giao tranh.",
      "review": "Cắm mắt nhiều hơn trước khi Baron xuất hiện.",
      "matches": {
        "VN2-1700000000": {
          "title": "Mở giao tranh đúng lúc",
          "text": "Sát thương cao nhất đội.",
          "build": { "status": "Hợp lý", "text": "Lên giày phép sớm." }
        }
      }
    }
  }
}
```

- Khóa trong `players` là mã người chơi đúng như trong sổ (Riot ID hoặc mã hồ sơ); khóa trong `matches` là mã trận.
- Ai có bài thì cần nhận xét đủ mọi trận người đó chơi trong buổi. Người chưa có bài chỉ được liệt kê ra.
- `overview`, `basis` và `build` có thể bỏ. Không tự ghi `reviewedMatches` và `itemSource`: lệnh điền hai mục này.

Nhập trận trước (`import-history`), rồi:

```bash
npm run import-review -- session-reviews/2026-12-24.json --dry-run
npm run import-review -- session-reviews/2026-12-24.json
```

Lệnh chạy thử chỉ đối chiếu với sổ. Lệnh thật dừng lại nếu trận trên database khác với sổ. Sau đó commit file cùng với sổ.

**Sổ được sửa làm bài phân tích bị ẩn:** site chỉ hiện bài khi số liệu các trận đúng như lúc nhập bài. Sau khi `import-history`, đọc lại file của buổi đó theo số liệu mới, sửa chỗ cần sửa, rồi chạy `import-review` cho file đó. Mỗi lần chỉ một file.

Ba buổi của website cũ (10, 15 và 17/12/2026) cũng có file trong `session-reviews/`, nên sửa theo cách trên. `seed` chỉ ghi bài cho ngày chưa có bài, không ghi đè bài đã nhập; bài cũ của buổi có sổ đã sửa thì `seed` bỏ qua và báo tên ngày.

### Site chưa hiện dữ liệu mới?

Khi `.env.local` có `SITE_URL` và `CRON_SECRET`, `seed`, `import-history` và `import-review` tự làm mới các trang và in `Refreshed the pages`.
Nếu không làm mới được, dữ liệu vẫn đã lưu: sau khoảng một phút, người vào đầu tiên còn thấy trang cũ, người vào sau mới thấy trang mới.

## Việc làm trên site

Bấm «Quản trị» và đăng nhập bằng tài khoản Admin để sửa hồ sơ người chơi, chốt đội hình trong ngày và ghi thu chi quỹ team.

## Kiểm tra project Supabase

```bash
npm run smoke-supabase
```

Lệnh này kiểm tra quyền truy cập, việc nhập dữ liệu và việc hai người ghi cùng lúc, mỗi mục một dòng `PASS` hoặc `FAIL`.
**Chỉ chạy khi project chưa có dữ liệu thật** (lúc mới cài đặt): lệnh ghi dữ liệu thử rồi tự xóa. Khi đã có dữ liệu riêng, nó báo `REFUSED` và không đổi gì.

## Cho trợ lý AI đọc dữ liệu (Remote MCP)

Site có sẵn một MCP server tại `https://<địa-chỉ-site>/api/mcp`. Nó **chỉ đọc** và không cần đăng nhập, nên ai biết địa chỉ cũng đọc được.
Trợ lý dùng nó để xem danh sách và hồ sơ người chơi, chia team cân bằng, và xem đội hình đã chốt. Thay `<địa-chỉ-site>` bằng địa chỉ thật.

Claude Code:

```bash
claude mcp add --transport http bpm-lol https://<địa-chỉ-site>/api/mcp
```

Cursor và các công cụ dùng file cấu hình `mcpServers`:

```json
{
  "mcpServers": {
    "bpm-lol": {
      "url": "https://<địa-chỉ-site>/api/mcp"
    }
  }
}
```

Ứng dụng khác (ví dụ Claude trên web hoặc desktop): tìm mục thêm connector hay MCP server từ xa và dán địa chỉ `https://<địa-chỉ-site>/api/mcp`.

## Khi có sự cố

- Mở `https://<địa-chỉ-site>/api/health`. `"ok":true` nghĩa là site đọc được database.
- Trang trống hết: thường do build khi Vercel chưa có đủ biến môi trường. Thêm biến rồi deploy lại.
- Vercel tự gọi `/api/health` ba ngày một lần, để project Supabase miễn phí không bị tạm ngưng vì không dùng. Nếu vẫn bị tạm ngưng, mở dashboard Supabase và khôi phục project.

## Dành cho người sửa code

```bash
npm run dev        # chạy trên máy, tại http://localhost:3000
npm test
npm run typecheck
npm run build
```

Không có `.env.local` thì các trang vẫn mở được nhưng trống. Khi `.env.local` trỏ vào project thật, mọi thay đổi bạn làm trên máy là thay đổi thật.
GitHub Actions chạy `typecheck`, `test` và `build` cho mỗi pull request và mỗi lần push lên `main`.

Thuật ngữ: [`GLOSSARY.md`](GLOSSARY.md). Quyết định kiến trúc: [`docs/adr/`](docs/adr/).
