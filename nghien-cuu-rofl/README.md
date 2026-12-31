# Đọc diễn biến từ ROFL cho BPM LoL

**Kết quả thử nghiệm ngày 15/12/2026** · Hai trận VN2 cùng bản 16.24.845.1217. Chưa có đối chứng hình ảnh hay trận độc lập. Không thay đổi luật và BXH.

## Hai đoạn đáng xem

- [Sona, trận 1667733540](VN2-1667733540.md) · 09:45,3 có dấu hiệu tung R, tiếp theo là hiệu ứng trên Miss Fortune. Khoảng 09:46,5 có dấu hiệu W trên Sona và Caitlyn. Đến 09:46,7 Sona hạ Miss Fortune với Caitlyn hỗ trợ. Có thể xác định thứ tự, chưa biết bên nào mở trước.
- [Morgana, trận 1667767677](VN2-1667767677.md) · Xem từ 23:21. Morgana hỗ trợ hạ Yone lúc 23:31,1 và Aurora lúc 23:35,4. Giữa hai mốc có dấu hiệu E cho Renekton. Sylas bị hạ lúc 23:36,5. Hai mốc R bao quanh là 14:22,4 và 24:02,0. Cần xem liệu có mục tiêu trong tầm, đồng đội có thể theo và giữ R có giúp bảo vệ tuyến sau hay không. Chưa có cơ sở kết luận bỏ lỡ.

## Độ tin cậy và giới hạn

| Muốn biết | Bằng chứng thu được | Kết luận cho phép |
|---|---|---|
| Ai tham gia hạ gục và khi nào | 65 + 66 mạng. Ghép chuỗi cập nhật 958 với dấu hiệu chết 197, kiểm tra người hạ và thứ tự hai đội. Tổng K/D/A và tham gia trước phút 15 khớp 20/20 lượt | Xem lại mốc cụ thể. Chưa kiểm chứng từng giây bằng hình ảnh |
| Tần suất, thời điểm dùng chiêu | Tổng SPELL1_CAST đến SPELL4_CAST. Mốc thử từ mẫu lặp trong gói 901 | Sona Q/W/E khớp 59/82/47. R chỉ tìm thấy 8 trên tổng 10. Chưa biết nguyên nhân lệch. Không dùng khoảng trống để quy lỗi |
| Buff ai | Morgana E có 27 mốc trùng tín hiệu hiệu ứng 311 và cặp nguồn, đích 1104. Suy ra 13 lần tự dùng, 8 cho Tristana và 2 mỗi người cho Lee Sin, Sylas, Renekton | Chưa biết ai cần khiên nhất, khiên chặn được gì hoặc có dùng quá muộn không |
| Chủ động mở hay phản giao tranh, bỏ lỡ, giữ KDA | Chưa dựng được vị trí, hướng, tầm nhìn theo đội, máu, năng lượng, khống chế và thời gian hồi chiêu đáng tin cậy | Không gán ý định. Các điểm đánh dấu chỉ để chọn đoạn xem. Bỏ sót pha không có mạng hoặc không có chiêu được nhận diện |
| Khác biệt giữa tướng | Nhận diện thử QWER cho Sona, Morgana và một phần R cho Lux, Swain | Chưa thể so tần suất giữa các tướng hay áp dụng cho mọi SP |

Ngưỡng 90 giây và cửa sổ 8 giây trước, 5 giây sau là thông số lọc thử. Không coi 90 giây là thời gian hồi R. Dữ liệu thử được dùng để tìm mẫu và kiểm tra lại cùng mẫu, nên tỷ lệ khớp tổng không phải độ chính xác dự báo. Đồng hồ hiển thị làm tròn 0,1 giây.

## Chạy cục bộ

Dùng Node.js 24 có sẵn Zstandard. Chạy tại thư mục này, thay đường dẫn bằng file tương ứng.

```sh
node xem-pha.mjs ~/Downloads/VN2-1667767677.rofl
node doc-replay.mjs ~/Downloads/VN2-1667767677.rofl
node kiem-tra.mjs ~/Downloads
```

Lệnh đầu in báo cáo Markdown. Lệnh thứ hai in JSON với thời gian tính bằng mili giây. Lệnh cuối so lại hai báo cáo mẫu và thử trường hợp file sai bản, bị cắt, sai thống kê. Không gửi dữ liệu ra ngoài, không xuất định danh tài khoản. Bộ đọc dừng khi sai phiên bản, giao thức hoặc đối chiếu KDA. Chỉ xử lý luồng trận, bỏ qua ảnh chụp trạng thái để tránh lặp sự kiện.

## Hướng kiểm chứng

Đối chiếu lần lượt các mốc R, E với hình ảnh replay đúng bản từ góc nhìn đội. Đặc biệt cần kiểm tra các mốc thiếu. Sau đó thử trên trận mới có cùng tướng, gồm cả tình huống giữ R hợp lý và tình huống không có mạng. Chỉ đánh giá một cơ hội cụ thể khi có chứng cứ về khả năng dùng chiêu, mục tiêu nhìn thấy trong tầm, khả năng phối hợp, rủi ro với chủ lực và phương án giữ chiêu. Tách chất lượng quyết định khỏi kết quả sau đó.

Tham khảo cấu trúc ROFL v2 trong [RoflLens](https://github.com/ss26367098/rofllens) và quy ước độ lệch có dấu trong [ROFL-X](https://github.com/Toastaspiring/ROFL-X/blob/main/src/rofl/block.rs). Mã sự kiện và dấu hiệu kỹ năng ở đây được suy ra trên hai file VN2. [Replay API của Riot](https://developer.riotgames.com/docs/lol#replay-api) hỗ trợ điều khiển phát lại, camera và ghi hình khi có client tương thích.
