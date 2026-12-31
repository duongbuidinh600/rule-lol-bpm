# Giao diện mới "Đấu trường" cho BPM LoL

## Mục đích

Đổi mới hẳn giao diện mọi trang để xem dễ hơn, ưu tiên điện thoại.
Giả định (chưa được xác nhận trực tiếp): người xem chủ yếu là thành viên trong nhóm, mở bằng
điện thoại để xem hạng của mình và thay đổi sau buổi gần nhất.

## Mục tiêu

- Màn hình đầu (390×844) thấy top 3 và ít nhất 5 hàng tiếp theo.
- Một phong cách thống nhất cho: bảng xếp hạng, lịch sử trận, chi tiết trận (tổng quan, thống kê),
  phân tích buổi đấu, chia team, người chơi, các hộp thoại, trang 404 và 500.
- Đi giữa 4 trang chính bằng một chạm.

## Không làm

- Không đổi luật chấm điểm, dữ liệu, API, MCP, database hay đường dẫn.
- Không đổi cách hiển thị tên (BXH dùng tên trong game, Chia team dùng tên thật).
- Không thêm chế độ sáng/tối, không thêm tính năng mới.

Coi là thất bại nếu: đẹp hơn nhưng khó đọc hơn, hoặc mất thông tin, chức năng đang có.

## Cách làm đã cân nhắc

Hướng hình ảnh (đã xem mockup, **chọn A**):

| Hướng | Được | Mất |
| --- | --- | --- |
| A · Đấu trường: nền xanh đen, nhấn xanh chanh | Top 3 nổi bật, khác hẳn bản cũ, dễ đọc | Bục top 3 tốn chỗ |
| B · Bảng tỉ số: nền sáng | Dễ đọc nhất | Ít không khí game |
| C · Hextech: xanh cổ vịt, vàng | Đậm chất LoL | Đọc chậm hơn |

Cách dựng (quyết định của người thiết kế):

1. **Chọn:** đổi token màu, phông trong `globals.css` và các thành phần dùng chung, rồi sửa bố cục
   từng trang. Giữ nguyên logic và cấu trúc dữ liệu.
2. Chỉ đổi token: rẻ, nhưng bố cục vẫn như cũ.
3. Viết lại toàn bộ thành phần: tự do nhất, nhưng dễ làm hỏng chức năng quản trị.

## Thiết kế

### Màu và chữ

| Vai trò | Giá trị |
| --- | --- |
| Nền / thẻ / bề mặt / viền | `#0b0e17` / `#141929` / `#1c2338` / `#2a3147` |
| Chữ / chữ phụ | `#eef1f8` / `#9aa3bb` |
| Nhấn và điểm cộng | `#c8ff3d` (chữ trên nền nhấn dùng màu nền) |
| Điểm trừ, đội Đỏ / đội Xanh | `#ff6b7f` / `#45d7ff` |

- Điểm cộng/trừ luôn có dấu, không chỉ dựa vào màu.
- Màu hạng chữ (S, A, B, C, D) giữ nguyên.
- Tiêu đề, hạng, điểm: Barlow Condensed 600/700. Nội dung: Be Vietnam Pro. Cả hai có tiếng Việt,
  nạp bằng `next/font`.
- Bỏ ảnh nền Rift và ảnh đầu trang. Nền phẳng.

### Khung trang

- Điện thoại (< 768px): thanh trên có logo, "Luật tính điểm", nút quản trị. Menu 4 mục cố định
  ở đáy (Xếp hạng, Lịch sử, Chia team, Người chơi), thay nút ☰. Chừa vùng an toàn của máy;
  menu không che nội dung cuối trang hay thông báo toast.
- Màn rộng: 4 mục nằm trên thanh trên như hiện nay, không có menu đáy.

### Bảng xếp hạng

Thứ tự từ trên xuống:

1. Tiêu đề và một dòng: buổi đã chốt, số trận, số thành viên (liên kết sang lịch sử, người chơi).
2. Bục top 3 (2 · 1 · 3): tên, điểm BXH, cộng/trừ buổi, hạng tăng/giảm.
3. Từ hạng 4: mỗi người một hàng: hạng, tăng/giảm, tên, cộng/trừ buổi, điểm.
4. Chú thích công thức và mốc trận.
5. Chưa xếp hạng, trận gần đây, quỹ team, nút tải file.

- Trên điện thoại, chạm một người (kể cả trên bục) để mở: Riot tag, số trận, điểm đầu buổi,
  điểm gốc, mức phạt. Dùng được bằng bàn phím (`aria-expanded`).
- Màn rộng: bục ở trên, bảng đủ cột như hiện nay ở dưới (từ hạng 4), cột bên giữ trận gần đây.
- Giữ nhãn "Tạm tính", "Chờ xác minh", "Mới", kể cả trên bục.
- Dưới 3 người có hạng: không vẽ bục, dùng hàng thường. Chưa có trận: giữ câu thông báo trống.

### Thông báo "đang phát triển"

Bỏ popup. Thay bằng một dòng ghi chú nhỏ ở cuối bảng xếp hạng, giữ nguyên cả hai câu.

### Các trang khác (bố cục mới, theo mockup ngày 31/12/2026)

| Trang | Bố cục |
| --- | --- |
| Lịch sử trận | Chọn buổi (cột ngày ở PC, dải ngày ở điện thoại), hai thẻ trận, biểu đồ cộng/trừ cả buổi |
| Trận · Tổng quan | Đầu trang tỉ số hai nửa, từng cặp cùng vị trí đối diện nhau, thanh so sánh hai đội |
| Trận · Thống kê | Thẻ đối đầu theo vị trí: hạng chữ, điểm, điểm đối đầu |
| Phân tích | Danh sách người chơi (cột ở PC, dải ngang ở điện thoại) và báo cáo của người đang chọn |
| Chia team | Hai đội đối diện, tổng điểm và chênh lệch, mỗi người một thẻ |
| Người chơi | Lưới thẻ theo hạng, người chưa xếp hạng ở dưới |
| Luật tính điểm | Các bước dạng thẻ với con số nổi bật |

Mockup chỉ vẽ phần chính. Mọi thông tin và thao tác đang có (chỉ số chi tiết, phép bổ trợ, ngọc,
trang bị, giải thích điểm, BXH cuối buổi, toàn văn luật, chức năng quản trị) phải còn,
mở ra bằng cách chạm hoặc nằm phía dưới. Không tràn ngang ở 320px, nút bấm cao tối thiểu 44px.

## Ràng buộc

- Next.js 15, React 19, Tailwind 4, Radix; không thêm thư viện giao diện.
- Tương phản chữ tối thiểu 4.5:1; giữ liên kết "Đến nội dung chính" và viền focus.
- `npm run typecheck`, `npm test`, `npm run build` phải qua.
- Kiểm tra bằng ảnh chụp mọi trang ở 390px và 1440px.

## Người làm tự quyết

Khoảng cách, bo góc, hiệu ứng chuyển nhẹ (tôn trọng `prefers-reduced-motion`), cách tách
thành phần, tên token.
