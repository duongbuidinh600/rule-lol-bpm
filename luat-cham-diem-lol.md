# BPM LoL — Luật chấm điểm, xếp hạng và chia đội

**Cập nhật ngày 25/12/2026** · Custom 5v5 Summoner’s Rift

Nhóm dùng một bảng xếp hạng (BXH) xuyên suốt, không đặt lại theo tuần hay tháng. **Chấm từng trận, chỉ cập nhật điểm và thứ hạng khi kết thúc buổi.** Cả hai trận ngày 15/12 dùng BXH cuối ngày 10/12 để tính đối đầu. [Sổ điểm ngày 15/12](lich-su-bang-xep-hang-lol.md#trận-vn2-1673146530) đã cập nhật theo mốc này, chưa áp dụng ưu tiên cuối bảng cho buổi đó.

## 1. Trình tự chấm một buổi

1. **Đầu buổi**, lấy điểm và thứ hạng trên toàn BXH chính thức đã chốt gần nhất. Dùng cùng mốc này để tính điểm cơ sở, đối đầu và quyền ưu tiên cuối bảng cho tất cả các trận trong buổi.
2. **Mỗi trận**, xác minh mã trận, người thực sự chơi, đội, vị trí, kết quả và thống kê của cả 10 người. Một hồ sơ có thể liên kết nhiều Riot ID. Khi mượn tài khoản, ghi điểm cho người cầm tài khoản đã được xác nhận.
3. Chấm hiệu suất theo vị trí, đổi sang hạng chữ và tính điểm trận theo mục 2–4. Lưu riêng kết quả từng trận. Dù trận đầu có thể làm đảo hạng, trận tiếp theo vẫn dùng BXH đầu buổi.
4. **Cuối buổi**, cộng điểm các trận đã chốt cho từng người, cập nhật số trận và xếp lại toàn bộ BXH một lần. Bảng này là mốc của buổi tiếp theo.

Khi chưa có BXH, mọi người dùng cột cân bằng, điểm đối đầu bằng 0 và chưa có người hưởng ưu tiên cuối bảng. Người mới chưa có hạng dùng cột cân bằng trong cả buổi đầu tham gia. Nếu một người chưa có hạng, cả hai bên trong cặp đối đầu nhận 0 điểm đối đầu.

## 2. Điểm hiệu suất theo vị trí

Dùng dữ liệu replay `.rofl` hoặc bảng thống kê cuối trận có đủ trường tương ứng. Dữ liệu thiếu được ghi rõ. Chỉ chốt trận khi đủ bằng chứng để xác định người chơi, vị trí, kết quả và hạng hiệu suất.

### Top, Mid và ADC

Dùng công thức 0–10 đã đối chiếu với OP Score công khai. `T` là thời lượng tính bằng phút. `K`, `D`, `A` lần lượt là hạ gục, số lần chết và hỗ trợ. `KP` là `(K + A) / tổng mạng đội mình`, bằng 0 khi đội có 0 mạng. Các tỷ trọng vàng và sát thương là phần của người chơi trong tổng của chính đội, viết dưới dạng số thập phân. Khi mẫu số bằng 0, tỷ trọng bằng 0.

Đặt `R(x, y, c) = (x − y) / (x + y + c)`, bằng 0 khi mẫu số bằng 0. Với vàng, sát thương, tầm nhìn và mục tiêu cá nhân, `x` là chỉ số của người chơi và `y` là chỉ số của người **cùng vị trí bên kia**. Sát thương lên tướng và sát thương mục tiêu dùng giá trị tổng cuối trận. Nếu cần ước lượng sát thương mục tiêu từ dữ liệu BPM LoL cũ, cộng sát thương lên trụ và quái sử thi rồi đánh dấu là ước lượng. Khi một trong hai bên thiếu cả số liệu mục tiêu lẫn dữ liệu để ước lượng, thành phần đối chiếu mục tiêu của cặp đó bằng 0.

```text
P thô = 1,926 + điểm vị trí
      + 2,48 × min(2, (K + A) / T)
      − 5,58 × D / T
      + 2,32 × KP
      + 2,62 × R(tổng mạng đội mình, tổng mạng đội địch, 10)
      + 4,95 × tỷ trọng vàng trong đội
      + 4,25 × tỷ trọng sát thương lên tướng trong đội
      + 0,33 × R(vàng, vàng đối thủ, 0)
      + 0,12 × R(sát thương lên tướng, sát thương lên tướng của đối thủ, 1000)
      + 0,25 × R(điểm tầm nhìn, điểm tầm nhìn đối thủ, 10)
      + 0,04 × R(sát thương mục tiêu, sát thương mục tiêu của đối thủ, 2500)
      + 0,076 × max(0, 25 − T)

P = giới hạn P thô trong [0; 10]
```

Điểm vị trí của **Top là 0**, **Mid là +0,07** và **ADC là +0,13**. [OP.GG giải thích OP Score](https://help.op.gg/hc/en-us/articles/31088715328665-OP-Score-explained)

### Support và Rừng

Dùng điểm thành phần 0–100 của BPM LoL v2 và thay trọng số theo bảng dưới. Với mỗi thành phần có dữ liệu hai bên, lấy **50% điểm cá nhân + 50% điểm đối chiếu cùng vị trí**. Điểm đối chiếu bằng `50 + 0,5 × (điểm cá nhân − điểm đối thủ)`. Nếu thiếu số liệu của đối thủ, dùng điểm cá nhân. Nếu thiếu số liệu của người chơi cho thành phần đó, dùng mốc 50 với trọng số cũ và ghi lại phần dữ liệu thiếu. Điểm hiệu suất bằng tổng điểm thành phần sau đối chiếu nhân với trọng số tương ứng, chia 100.

| Vị trí | KDA | KP | Sát thương tướng | Tầm nhìn | CS | Quái sử thi | Trụ | Hỗ trợ thực tế | Sống sót | Sau phút 15 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Support | 7% | 12% | 5% | 24% | 3% | 10% | 4% | 24% | 8% | 3% |
| Rừng | 12% | 18% | 11% | 10% | 11% | 10% | 4% | 9% | 9% | 6% |

KDA, KP và chỉ số sau phút 15 cộng lại chiếm **22%** ở Support. Hỗ trợ thực tế tính từ khống chế, hồi máu và tạo khiên lên đồng đội. Ở Rừng, quái sử thi và trụ cộng lại chiếm **14%**. Công thức chi tiết nằm trong bảng bên dưới.

Để tính từ số liệu thô, giới hạn từng thành phần cá nhân trong **[0; 100]** và làm tròn hai chữ số. Làm tròn hai chữ số lần nữa sau khi đối chiếu cùng vị trí. Với Rừng, mốc sát thương tướng/phút là **550** và CS/phút là **5,4**. Với Support, hai mốc là **360** và **1,8**. CS gồm lính đường và quái rừng.

| Thành phần | Cách tính trước khi đối chiếu cùng vị trí |
|---|---|
| KDA | `20 × (K + A) / max(1, D)`, dùng tỷ lệ KDA làm tròn ba chữ số |
| KP | `100 × KP`, dùng tỷ lệ KP làm tròn bốn chữ số. Nếu đội có 0 mạng, ghi KP là thiếu dữ liệu cho thành phần này |
| Sát thương tướng | `65 × sát thương tướng/phút ÷ mốc sát thương của vị trí` |
| Tầm nhìn | `100 × điểm tầm nhìn ÷ (1,2 × max(1, T))` |
| CS | `65 × CS/phút ÷ mốc CS của vị trí` |
| Quái sử thi | `10 × (sát thương lên quái sử thi / 12000 + 2 × số lần tham gia hạ + 3 × số lần cướp + số lần hỗ trợ cướp)` |
| Trụ | `12,5 × (sát thương lên trụ / 8000 + 2 × số lần tham gia phá trụ)` |
| Hỗ trợ thực tế | `20 × (giây khống chế lên tướng / 100 + hồi máu đồng đội / 8000 + khiên lên đồng đội / 8000)` |
| Sống sót | `100 × (1 − số giây nằm xuống / max(1, T × 60))` |
| Sau phút 15 | `200 × số lượt tham gia hạ gục sau phút 15 / max(1, T − 15)`. Với trận dài ít nhất 15 phút, có thể ước lượng số lượt sau phút 15 bằng `K + A cả trận − số lượt tham gia trước phút 15`, nếu replay có số lượt trước phút 15 hợp lệ |

## 3. Ngưỡng hạng chữ

Dùng điểm hiệu suất chưa làm tròn để xếp loại. Đọc ngưỡng từ cao xuống thấp. Dưới ngưỡng C là D.

| Vị trí | Thang điểm | C từ | B từ | A từ | A+ từ | S từ | S+ từ |
|---|---|---:|---:|---:|---:|---:|---:|
| Top, Mid, ADC | 0–10 | 2,60 | 4,10 | 5,60 | 6,30 | 6,80 | 7,90 |
| Support | 0–100 | 46,8 | 52,8 | 60,5 | 63,7 | 66,6 | 68,5 |
| Rừng | 0–100 | 39,3 | 53,5 | 64,6 | 66,8 | 69,6 | 71,7 |

Các ngưỡng Support và Rừng là ngưỡng thử từ 24 lượt lịch sử mỗi vị trí. Khi trao MVP và ACE, xét hạng chữ cao nhất trong đội thắng và đội thua. Quy ước khi hai người cùng hạng chữ là so tỷ lệ `(điểm hiệu suất − cận dưới) ÷ (cận trên − cận dưới)` trong khoảng của hạng đó. Dùng 0 làm cận dưới của D và điểm tối đa của thang làm cận trên của S+. Nếu tỷ lệ vẫn bằng nhau, đồng hạng. MVP và ACE không có điểm thưởng riêng.

## 4. Tính điểm từng trận

### Điểm cơ sở theo thứ hạng đầu buổi

Từ **25/12/2026**, khi đạt B, C hoặc D, người đứng **hạng 1** đầu buổi bị trừ thêm **0,75**, **hạng 2** trừ thêm **0,50** và **hạng 3** trừ thêm **0,25** so với mức cân bằng. Áp dụng cả khi thắng. Bảng dưới đã tính khoản trừ này.

Trước ngày đó, cả ba hạng dùng điểm cơ sở B là 0,00, C là −1,25 và D là −2,00. Hạng **8–10** nhận thưởng thêm khi đánh từ A trở lên. Hạng **4–7**, từ **11 trở xuống** và người chưa có thứ hạng dùng mức cân bằng.

| Hạng chữ | Hạng 1 | Hạng 2 | Hạng 3 | Mức cân bằng | Hạng 8–10 |
|:---:|---:|---:|---:|---:|---:|
| S+ | +1,85 | +1,85 | +1,85 | +1,85 | +2,10 |
| S | +1,60 | +1,60 | +1,60 | +1,60 | +1,85 |
| A+ | +1,20 | +1,20 | +1,20 | +1,20 | +1,50 |
| A | +0,80 | +0,80 | +0,80 | +0,80 | +1,10 |
| B | −0,75 | −0,50 | −0,25 | 0,00 | 0,00 |
| C | −1,50 | −1,25 | −1,00 | −0,75 | −0,75 |
| D | −2,25 | −2,00 | −1,75 | −1,50 | −1,50 |

### Điều chỉnh theo đối thủ cùng vị trí

Áp dụng từ buổi **15/12/2026**. Lấy hạng chính thức của hai người trên toàn BXH lúc bắt đầu buổi. Hạng dự kiến chỉ dùng chia đội. Khi một người chưa có hạng hoặc chưa xác định được đúng cặp, cả hai nhận 0 điểm đối đầu.

Quy đổi D = 0, C = 1, B = 2, A = 3, A+ = 4, S = 5, S+ = 6. Tính từ phía người có hạng cao hơn đầu buổi. Nếu đồng hạng, chọn một trong hai phía để tính điểm ban đầu.

| Chênh hạng | Kỳ vọng người hạng cao hơn | Khoảng điểm người hạng cao | Khoảng điểm người hạng thấp |
|---|---|---|---|
| 0–2 | Chênh điểm BXH chia 1,25, giới hạn từ −2 đến 2 bậc | −0,40 đến +0,40 | −0,40 đến +0,40 |
| 3–4 | 1 bậc | −0,40 đến +0,20 | −0,20 đến +0,40 |
| 5–7 | 2 bậc | −0,50 đến 0 | 0 đến +0,50 |
| Từ 8 | 3 bậc | −0,60 đến 0 | 0 đến +0,60 |

1. Lấy bậc hạng chữ của người hạng cao trừ bậc của người hạng thấp.
2. Trừ kỳ vọng khỏi chênh lệch thực tế rồi nhân 0,20. Giới hạn kết quả theo cột người hạng cao. Giữ nguyên độ chính xác cho đến khi tính xong điểm trận.
3. Điểm đối đầu ban đầu của người hạng thấp bằng số đối của kết quả trên. Khi cách nhau từ 5 hạng, người hạng cao chỉ có thể hòa hoặc bị trừ ở phần đối đầu. Điểm cơ sở và điểm thắng thua vẫn tính riêng.
4. **Từ 25/12/2026, khi hai người cùng vị trí đều thuộc Top 1–4 đầu buổi**, tính riêng cho từng người `điểm đối đầu = min(0, điểm đối đầu ban đầu)`. Giữ nguyên điểm âm và 0, đưa điểm dương về 0. Sau đó mới cộng với điểm cơ sở và điểm thắng/thua. Các cặp có người ngoài Top 4 giữ cách tính ở bước 3.

Ví dụ hạng 1 gặp hạng 2, nếu điểm đối đầu ban đầu lần lượt là −0,40 và +0,40 thì ghi **−0,40 và 0,00**. Nếu hạng 1 được +0,20 và hạng 2 bị −0,20 thì ghi **0,00 và −0,20**.

Ví dụ hạng 1 gặp hạng 10, nếu đạt S so với C thì người hạng 1 nhận 0. Nếu đạt A so với C thì nhận −0,20. Nếu cùng đạt B thì nhận −0,60 và người hạng 10 nhận +0,60.

### Kết quả trận và hệ số vị trí

**Hệ số đã chốt, áp dụng từ 17/12/2026.** Các trận trước ngày này giữ nguyên hệ số và điểm đã ghi trong sổ.

1. Tính tổng bằng **điểm cơ sở + điểm kết quả + điểm đối đầu**. Thắng cộng **0,25**, thua trừ **0,25**.
2. Nếu tổng dương, nhân với **1,05** cho Top, Rừng, Mid và ADC hoặc **0,80** cho Support. Nếu tổng bằng 0 hoặc âm, giữ nguyên ở bước này.
3. Sau hệ số vị trí, áp dụng mức điều chỉnh theo thứ hạng bên dưới. Điểm dương giảm, điểm âm bị trừ nhiều hơn và điểm 0 giữ nguyên.
4. Gọi kết quả sau các bước trên là `X`. Giữ nguyên độ chính xác và áp dụng ưu tiên dưới đây trước khi giới hạn và làm tròn điểm trận.

### Hệ số trách nhiệm và chênh lệch thứ hạng

Từ **25/12/2026**, dùng hạng chính thức đầu buổi của hai người cùng vị trí. Nếu đồng hạng, chưa có hạng hoặc chưa xác định được đối thủ, bỏ qua bước này. Điểm đối đầu ở mục trên vẫn tính riêng.

**Mức trách nhiệm** áp dụng cho từng người thuộc Top 1–4, kể cả khi họ đối đầu với nhau. Mỗi người chịu mức theo hạng của mình, dù xếp trên hay dưới đối thủ. Từ hạng 5 trở xuống, mức trách nhiệm là 0%.

| Hạng đầu buổi | Mức trách nhiệm | Điểm dương | Điểm âm |
|---|---:|---:|---:|
| 1 | 20% | ×0,80 | ×1,20 |
| 2 | 15% | ×0,85 | ×1,15 |
| 3 | 10% | ×0,90 | ×1,10 |
| 4 | 5% | ×0,95 | ×1,05 |

Hạng 4 vẫn dùng điểm cơ sở cân bằng cho B, C và D. Mức 5% áp dụng sau hệ số vị trí khi gặp hạng 1–3, 5 hoặc 6. Từ hạng 7 trở xuống, mức theo chênh lệch hạng cao hơn nên được dùng thay thế.

**Mức theo chênh lệch hạng** chỉ áp dụng cho người xếp cao hơn trong cặp đấu, kể cả khi người đó nằm ngoài Top 4.

| Cách nhau | Mức điều chỉnh | Điểm dương | Điểm âm |
|---|---:|---:|---:|
| 0–2 hạng | 0% | ×1,00 | ×1,00 |
| 3–4 hạng | 15% | ×0,85 | ×1,15 |
| 5–6 hạng | 25% | ×0,75 | ×1,25 |
| 7–8 hạng | 35% | ×0,65 | ×1,35 |
| Từ 9 hạng | 40% | ×0,60 | ×1,40 |

**Mỗi người chỉ dùng mức cao hơn một lần.** Ví dụ, hạng 1 gặp hạng 4 thì hạng 1 dùng 20% vì mức trách nhiệm cao hơn mức chênh hạng 15%. Hạng 4 dùng mức trách nhiệm 5% của mình. Hạng 1 gặp hạng 7 dùng 25% vì chênh 6 hạng. Phần giảm của người xếp cao hơn không chuyển cho đối thủ. Điểm đối đầu vẫn tuân theo quy tắc Top 4 ở trên.

**Ngoại lệ đã chốt cho 22 và 24/12/2026.** Chấm lại cả bốn trận theo toàn bộ luật ngày 25/12. Hai trận 22/12 dùng BXH 17/12. Hai trận 24/12 vẫn dùng [mốc 22/12 cũ](lich-su-bang-xep-hang-lol.md#mốc-chấm-riêng-cho-buổi-24122026) để tính điểm cơ sở, đối đầu, trách nhiệm, chênh hạng và ưu tiên. Cộng điểm buổi 24/12 vào **điểm gốc** của bảng 22/12 đã tính lại. Mỗi buổi tự tính mức phạt thiếu trận ở mục 5.

### Ưu tiên 3 người cuối BXH

Từ **17/12/2026**, lấy 3 người đứng cuối **toàn bộ BXH chính thức đầu buổi**, bất kể điểm âm hay dương. Giữ nguyên mức ưu tiên cho từng người trong cả buổi. Ai nghỉ thì suất đó để trống. Hạng dự kiến và thứ tự trong 10 người tham gia chỉ dùng để chia đội.

Ưu tiên áp dụng vào điểm trận sau hệ số vị trí, giữ nguyên điểm hiệu suất và hạng chữ. Với BXH có 12 người, ba cột dưới lần lượt tương ứng hạng 10, 11 và 12.

| Hạng chữ | Thứ 3 từ cuối | Áp chót | Cuối bảng |
|:---:|---:|---:|---:|
| S+, S | Tăng 15% | Tăng 30% | Tăng 50% |
| A+ | Tăng 10% | Tăng 25% | Tăng 40% |
| A | Tăng 10% | Tăng 20% | Tăng 30% |
| B | +0,10 điểm | +0,15 điểm | +0,25 điểm |
| C | Giảm trừ 15% | Giảm trừ 25% | Giảm trừ 40% |
| D | Giảm trừ 5% | Giảm trừ 15% | Giảm trừ 25% |

- **S+ đến A** chỉ tăng khi `X > 0`. **B** cộng số điểm cố định kể cả khi `X` bằng 0 hoặc âm. **C và D** chỉ giảm mức trừ khi `X < 0`. Các trường hợp khác giữ nguyên `X`.
- **Nếu trùng nhóm hạng 8–10**, tính riêng hai phương án. Một phương án dùng điểm cơ sở hạng 8–10 và bỏ qua ưu tiên cuối bảng. Phương án còn lại dùng điểm cơ sở cân bằng và áp dụng ưu tiên cuối bảng. Cả hai cùng tính kết quả, đối đầu và hệ số vị trí. Lấy điểm cao hơn trước khi làm tròn, không cộng dồn.

### Giới hạn và làm tròn

| Đối tượng | Điểm thấp nhất mỗi trận | Điểm cao nhất mỗi trận |
|---|---:|---:|
| Người chơi thông thường | −2,50 | +2,50 |
| Cả 3 người cuối BXH | −2,50 | **Không giới hạn** |

Với người hưởng ưu tiên, không giới hạn điểm cộng ở bất kỳ bước nào của phép tính điểm trận. Áp dụng giới hạn tương ứng rồi làm tròn điểm trận đến hai chữ số thập phân.

**Ví dụ tính điểm**

- Top 1 đi Rừng gặp hạng 7, đạt C và thua, điểm đối đầu −0,50. Tổng `−1,50 − 0,25 − 0,50 = −2,25`. Nhân 1,25 được −2,8125, chạm mức trừ tối đa nên ghi **−2,50**.
- Top 1 đi Mid gặp hạng 5, đạt S và thắng, điểm đối đầu 0. Điểm trận là `(1,60 + 0,25) × 1,05 × 0,80 ≈ +1,55`.
- Hạng 4 gặp hạng 5, nếu điểm sau hệ số vị trí là +2,00 thì nhận **+1,90**. Nếu là −2,00 thì nhận **−2,10**.
- Hạng 4 gặp hạng 11 ở đường trên, thắng hai trận, điểm đối đầu đều bằng 0. Trận S nhận `(1,60 + 0,25) × 1,05 × 0,65 ≈ +1,26`. Trận A nhận `(0,80 + 0,25) × 1,05 × 0,65 ≈ +0,72`. Tổng buổi **+1,98**.
- Với cùng tổng +2,00 trước hệ số, không có điều chỉnh thứ hạng hay ưu tiên cuối bảng, Top, Rừng, Mid và ADC nhận **+2,10**, còn Support nhận **+1,60**. Nếu tổng là −1,00, cả năm vị trí đều nhận **−1,00**.
- Hạng 2 đạt B, gặp đối thủ trong Top 4 và có điểm đối đầu bằng 0. Nếu thắng, nhận `(−0,50 + 0,25) × 1,15 ≈ −0,29`. Nếu thua, nhận `(−0,50 − 0,25) × 1,15 ≈ −0,86`.
- Hạng 2 gặp hạng 12, đạt B và thắng, điểm đối đầu −0,40. Tổng `−0,50 + 0,25 − 0,40 = −0,65`. Nhân 1,40 được **−0,91**.
- Hạng 3 gặp hạng 6, đạt B và thua, điểm đối đầu −0,20. Nhận `(−0,25 − 0,25 − 0,20) × 1,15 = −0,805`, làm tròn thành **−0,81**.
- Hạng 2 đánh C và thua khi chưa xác định được đối thủ, nhận `−1,25 − 0,25 = −1,50`. Hạng 6 trong cùng tình huống nhận `−0,75 − 0,25 = −1,00`.
- Hạng 9 ngoài nhóm 3 người cuối, đánh A+ ở ADC và thắng, đối đầu bằng 0, nhận `(1,50 + 0,25) × 1,05 ≈ +1,84`.
- Hạng 10 trong BXH 12 người đánh Rừng đạt A, thắng, đối đầu bằng 0. Theo nhóm 8–10 được `(1,10 + 0,25) × 1,05 = 1,4175`. Theo ưu tiên thứ 3 từ cuối được `(0,80 + 0,25) × 1,05 × 1,10 = 1,21275`. Chọn mức cao hơn và ghi **+1,42**.
- Nếu cả ba cùng đạt C với `X = −1,00`, lần lượt ghi **−0,85**, **−0,75** và **−0,60**.
- Người cuối BXH 12 người đánh ADC đạt S, thắng và được +0,40 đối đầu, nhận `(1,60 + 0,25 + 0,40) × 1,05 × 1,50 = 3,54375`, làm tròn thành **+3,54**.
- Người cuối bảng đánh B với X bằng 0 nhận **+0,25**. Nếu đánh C với X bằng −1,00 thì nhận **−0,60**. Nếu đánh D với X bằng −1,50 thì nhận **−1,13**.

## 5. Bảng xếp hạng xuyên suốt

### Điểm gốc

Mỗi mã trận chỉ tính một lần. Buổi đầu ngày 10/12/2026 bắt đầu từ **0,00**. Người mới dùng điểm khởi tạo đã xác nhận hoặc **0,00**. Cộng các điểm trận đã làm tròn của từng người vào điểm gốc trước buổi. Ví dụ, hai trận **+0,50** và **−2,00** cho tổng **−1,50**. Điểm gốc từ **+0,77** còn **−0,73**.

### Điều chỉnh theo số trận

Áp dụng từ BXH cuối buổi **22/12/2026**. Chỉ tính một lần khi chốt buổi, cho cả những người nghỉ.

1. Đếm tổng số trận đã chốt từ đầu đến hết buổi này. Mỗi người được tính một lượt cho mỗi trận đã tham gia, kể cả khi đổi Riot ID.
2. Lấy nhóm đã chơi **ít nhất 80%** tổng số trận. Tính trung bình số trận của nhóm rồi làm tròn tới số nguyên gần nhất (0,5 làm tròn lên) để ra **mốc M**. Nếu không ai đạt 80%, tạm không phạt trong buổi đó.
3. Với từng người đã chơi **n** trận, tính theo công thức dưới đây. Giữ nguyên độ chính xác của tỷ lệ thiếu, chỉ làm tròn điểm phạt đến hai chữ số thập phân.

```text
Điểm gốc mới = Điểm gốc trước buổi + Tổng điểm các trận trong buổi
Tỷ lệ thiếu = max(0, (M − n) / M)
Điểm phạt = làm tròn(10 × tỷ lệ thiếu², 2)
Điểm BXH = Điểm gốc mới − Điểm phạt
```

- Đạt hoặc vượt mốc thì không bị trừ. Điểm gốc âm vẫn trừ cùng mức như điểm dương.
- **Không trừ chồng.** Mỗi buổi tính lại mức phạt từ đầu. Người nghỉ giữ nguyên điểm gốc và số trận, nhưng điểm BXH có thể đổi khi mốc thay đổi.
- Xếp theo điểm BXH giảm dần. Bằng điểm thì đồng hạng và giữ thứ tự đầu buổi. Dưới 5 trận gắn nhãn *tạm tính*.
- Khi bắt đầu buổi tiếp theo, dùng **điểm BXH sau phạt và hạng chính thức** để tính đối đầu, trách nhiệm, ưu tiên và chia đội. Giữ nguyên mốc đó suốt buổi. Chỉ **điểm gốc** được chuyển tiếp để cộng điểm trận.
- Lưu hạng chữ và điểm từng trận trong lịch sử theo ngày. Khi sửa một trận đã chốt, kiểm tra lại các buổi sau theo thứ tự thời gian và phiên bản luật tương ứng.

Ví dụ, mốc 22/12 là 8 trận. DũngPV chơi 2 trận, có −0,77 điểm gốc và bị trừ 5,63, còn **−6,40**. Đến 24/12, 9 người đạt ngưỡng 80% đã chơi tổng cộng 82 lượt, nên mốc mới là 9. DũngPV chơi thêm 2 trận và ghi +4,78. Điểm gốc mới là −0,77 + 4,78 = **4,01**. Với 4 trận, mức phạt mới là 10 × (5/9)² ≈ **3,09**, còn **0,92 điểm BXH**.

## 6. Chia đội

Admin chọn 10 người tham gia. Hệ thống áp dụng luật theo ngày thi đấu ở Việt Nam. Anh em tự chọn vị trí.

### Thứ 3 và các ngày ngoài thứ 5

Xếp theo hạng rồi đánh số suất 1–10 trong nhóm đã chọn. Từ **25/12/2026**, áp dụng các suất sau.

| Đội | Suất trong 10 người đã chọn |
|---|---|
| Xanh | 1 · 3 · 6 · 8 · 10 |
| Đỏ | 2 · 4 · 5 · 7 · 9 |

- Admin có thể gán hạng dự kiến cho người chưa có hạng chính thức. Hạng dự kiến chỉ dùng để chia theo suất.
- Khi trùng hạng, hạng chính thức đứng trước hạng dự kiến. Cùng hạng chính thức thì giữ thứ tự trên BXH. Cùng hạng dự kiến thì xếp theo tên. Người chưa có cả hai loại hạng đứng cuối theo tên.

### Thứ 5 · Cân bằng tổng điểm BXH

- Cả 10 người phải có **điểm BXH chính thức sau phạt thiếu trận**. Chấp nhận điểm 0 và điểm âm. Không thay điểm thiếu bằng 0 hoặc dùng hạng dự kiến.
- Xét **126 cách chia 5–5** sau khi loại các phương án chỉ đảo màu đội. Chọn cách có **|tổng điểm Xanh − tổng điểm Đỏ| nhỏ nhất**. Không ép cặp, giới hạn số người Top 4 hay phân vai.
- Khi bằng mức chênh, ưu tiên phương án có ít cặp đồng đội trùng với đội hình đã chốt thứ 3 cùng tuần nhất. Mỗi cặp tính một lần dù đổi màu đội. Nếu vẫn hòa hoặc chưa chốt đội hình thứ 3, lấy phương án đầu tiên theo thứ tự suất tăng dần của đội Xanh, quy ước suất 1 ở đội Xanh.
- Admin chọn danh sách và chốt kết quả tự động. Không thể đổi người giữa hai đội bằng tay. Khi thay người tham gia, hệ thống tính lại cả hai đội.
- Lúc chốt, lưu hạng và điểm của từng người, tổng mỗi đội và mức chênh. Mọi người xem được bảng điểm cùng đội hình mà không cần đăng nhập. Điểm chia đội giữ nguyên khi BXH cập nhật.

Cả hai cách đều cho phép mọi người xem luật và đội hình đã chốt. Khi chọn lại người tham gia, hệ thống điền sẵn 10 người và chỉ thay đội hình công khai sau khi admin chốt lại.

## 7. Trường hợp chưa chốt

Nếu có người đồng hạng ở ranh giới hoặc trong nhóm 3 người cuối, nhóm chưa thống nhất cách phân bổ các mức ưu tiên cho những người đồng hạng.
