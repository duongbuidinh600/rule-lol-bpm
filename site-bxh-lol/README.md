# BPM LoL · Bản xem trước

## Làm tiếp trên PC

Cài Git, Python 3.9 trở lên và Node.js. Từ PowerShell, clone repo và chạy máy chủ nội bộ.

```powershell
git clone https://github.com/duyhai59/rule-lol-bpm.git
cd rule-lol-bpm/site-bxh-lol
python -m pip install tzdata
python serve.py
```

Mở [bản xem trước website](http://127.0.0.1:8765/). Trong tab **Chia team**, đăng nhập quản trị với mật khẩu được tạo trong `.local/admin-password.txt` ở lần chạy đầu trên PC. Đội hình đã xuất có sẵn trong [dist/team-lineup.json](dist/team-lineup.json). Các lần chỉnh tiếp trên PC lưu vào `.local/lineups.json`.

## Cập nhật Sites

Sau khi chốt đội hình, chạy `python serve.py --export-lineup` trong thư mục `site-bxh-lol` để cập nhật file cho khách xem. Trong workspace Sites cũ, đồng bộ `dist/` và `.openai/hosting.json` vào Site **BPM LoL** hiện có rồi deploy. Kiểm tra [tab Chia team trên tên miền cũ](https://bpm-lol-custom.nguy-n-kh-nh-8864.chatgpt.site/#chia-team) trong cửa sổ ẩn danh.

## Bảng xếp hạng và lịch sử

```sh
node sync-history.mjs
```

Bảng hiện hành và lịch sử lấy từ [sổ Markdown](../lich-su-bang-xep-hang-lol.md). Buổi đầu ngày 10/12/2026 bắt đầu từ 0,00 và cộng điểm đã chốt của hai trận.

Khi sổ thay đổi, chạy lại `node sync-history.mjs` rồi tải lại trang. Ghi trận theo mẫu trong sổ và dùng mã trận duy nhất. Script lấy bảng sau từng trận theo thứ tự các mục trong sổ. Có thể bổ sung `**MVP** — …` và `**ACE** — …` nếu muốn hiện hai danh hiệu trong trang chi tiết.

Bấm thẻ **Người chơi** trên bảng xếp hạng để mở danh sách. Dùng **Sửa** để đặt tag hoặc nhập nhiều Riot ID, mỗi ID một dòng. Danh sách chờ gán cho phép chọn thành viên cho Riot ID đang tách riêng. Các thay đổi ghi vào [players.json](dist/players.json) trên máy chủ xem trước nội bộ. Trang tĩnh dùng file này để hiển thị danh sách.

## Minh họa

Ảnh tướng, trang bị, phép bổ trợ và ngọc lấy từ [Riot Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon). Bản xem trước có sẵn ảnh cho hai trận đầu. Các ảnh khác tải từ CDN của Riot khi có dữ liệu phù hợp. Mã và tên mảnh chỉ số đối chiếu từ [dữ liệu trò chơi bản 16.24](https://raw.communitydragon.org/16.24/plugins/rcp-be-lol-game-data/global/vi_vn/v1/perks.json).

[Ảnh đấu trường](dist/assets/arena.jpg) được tạo bằng công cụ ImageGen tích hợp.

> Stylized concept-art asset for the wide hero banner of a dark, premium Vietnamese fantasy-esports leaderboard. Low-light nearly black and dark purple fantasy landscape, high viewpoint overlooking an original abandoned circular stone dueling arena on a jagged floating mountainside, wide base ring of weathered masonry and one very fine electric-violet energy seam, distant fog, subtle purple light glancing off rocks. Strong composition concentrated exclusively on the right half, vast quiet dark black-violet negative space on the left for typography and statistics, edges fade naturally into darkness. Moody AAA editorial concept art, refined contrast, soft purple atmospheric perspective with some small warm ember highlights, wide 3:2 framing designed to crop further to a shallow panoramic banner. No characters, no logos, no symbols, no text, no UI, no recognizable game maps or assets.

## Triển khai

Push lên `main` sẽ chạy workflow `.github/workflows/trigger-jenkins.yml`. Workflow gọi Jenkins job `bpm/rule-lol-bpm/main` để build image và deploy lên namespace `bpm`.
