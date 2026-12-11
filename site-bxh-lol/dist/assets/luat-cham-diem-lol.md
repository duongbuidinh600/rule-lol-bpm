# Luật chấm điểm custom LoL và bảng xếp hạng

Áp dụng cho custom 5v5 Summoner’s Rift. Mỗi lượt chơi có một hạng hiệu suất và một mức điểm cộng hoặc trừ. Tất cả các trận đã xác nhận cập nhật cùng một bảng xếp hạng xuyên suốt.

## 1. Trình tự chấm và trận đầu

1. Xác minh mã trận, người chơi, đội, vị trí thực tế, đội thắng và thống kê cuối trận của cả 10 người. Khi có tài khoản mượn, ghi người thực tế cầm tài khoản theo xác nhận của chính trận đó.
2. Chụp lại điểm và thứ hạng của mọi người **trước trận**. Cả 10 người dùng cùng một bảng đã xác nhận cho bước tính này.
3. Tính điểm hiệu suất, đổi sang hạng chữ, rồi tính điểm cộng hoặc trừ. Sau khi chấm xong cả trận, cộng trực tiếp điểm trận vào điểm BXH trước trận.
4. **Trận đầu của bảng chưa có thứ hạng dùng cột cân bằng và điểm đối đầu bằng 0.** Khi đã có bảng xác nhận, dùng thứ hạng và điểm BXH trước trận. Người mới dùng cột cân bằng trong lần đầu tham gia, và điểm đối đầu của cặp bằng 0 nếu một trong hai người chưa có thứ hạng.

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

KDA, KP và chỉ số sau phút 15 cộng lại chiếm **22%** ở Support. Hỗ trợ thực tế tính từ khống chế, hồi máu và tạo khiên lên đồng đội. Ở Rừng, quái sử thi và trụ cộng lại chiếm **14%**. [Cách tính các thành phần BPM LoL](/Applications/Project/bpm-lol/.agents/skills/cham-diem-replay-lol/scripts/score_replays.py:134)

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

Các ngưỡng Support và Rừng là ngưỡng thử từ 24 lượt lịch sử mỗi vị trí. Khi trao MVP và ACE, xét hạng chữ cao nhất trong đội thắng và đội thua. Quy ước khi hai người cùng hạng chữ là so tỷ lệ `(điểm hiệu suất − cận dưới) ÷ (cận trên − cận dưới)` trong khoảng của hạng đó. Dùng 0 làm cận dưới của D và điểm tối đa của thang làm cận trên của S+. Nếu tỷ lệ vẫn bằng nhau, đồng hạng.

## 4. Điểm cơ sở và điều chỉnh theo đối thủ

### Điểm cơ sở theo thứ hạng trước trận

Hạng **1–3** chịu mức trừ thêm khi đánh C hoặc D. Hạng **8–10** nhận thưởng thêm khi đánh từ A trở lên. Hạng **4–7**, từ **11 trở xuống** và người chưa có thứ hạng dùng mức cân bằng.

| Hạng chữ | Hạng 1–3 | Mức cân bằng | Hạng 8–10 |
|:---:|---:|---:|---:|
| S+ | +1,85 | +1,85 | +2,10 |
| S | +1,60 | +1,60 | +1,85 |
| A+ | +1,20 | +1,20 | +1,50 |
| A | +0,80 | +0,80 | +1,10 |
| B | 0,00 | 0,00 | 0,00 |
| C | −1,25 | −0,75 | −0,75 |
| D | −2,00 | −1,50 | −1,50 |

### Điều chỉnh theo đối thủ cùng vị trí

Khoản này đo mức vượt hoặc hụt kỳ vọng theo điểm xếp hạng trước trận, với mốc hiệu lực ở mục 1. Dùng điểm xếp hạng chưa làm tròn của cả hai người và vị trí thực tế trong trận. Nếu chưa xác định được cặp cùng vị trí, khoản điều chỉnh bằng 0.

| Hạng chữ | D | C | B | A | A+ | S | S+ |
|:---:|---:|---:|---:|---:|---:|---:|---:|
| Bậc | 0 | 1 | 2 | 3 | 4 | 5 | 6 |

```text
Chênh lệch kỳ vọng = (điểm BXH mình − điểm BXH đối thủ) / 1,25
                    giới hạn trong [−2; +2] bậc

Chênh lệch thực tế = bậc của mình − bậc của đối thủ

Điểm đối đầu = 0,20 × (chênh lệch thực tế − chênh lệch kỳ vọng)
               giới hạn trong [−0,40; +0,40]
```

Ví dụ, hai người có điểm trước trận **+1,58** và **−0,93**. Người có điểm cao hơn được kỳ vọng hơn hai bậc. Nếu cả hai cùng đánh B, người có điểm cao hơn nhận **−0,40**, người còn lại nhận **+0,40**. Hai người ngang điểm trước trận và cùng đánh B nhận **0,00**. Hệ số 1,25 và trần 0,40 là thông số thử.

### Điểm cộng/trừ cuối trận

1. Cộng điểm cơ sở, điểm kết quả và điểm đối đầu. Thắng **+0,25**, thua **−0,25**.
2. Nếu tổng dương, nhân **0,90** với Support, **1,00** với Rừng hoặc **1,05** với Top, Mid và ADC. Tổng âm hoặc bằng 0 giữ theo giá trị đã tính.
3. Giới hạn điểm trong **[−2,50; +2,50]** rồi làm tròn hai chữ số thập phân. Giá trị này là điểm trận đưa vào bảng xếp hạng.

Ví dụ, người hạng 2 đánh C và thua, với điểm đối đầu bằng 0, nhận `−1,25 − 0,25 = −1,50`. Người hạng 6 trong cùng tình huống nhận `−0,75 − 0,25 = −1,00`. Người hạng 9 đánh A+ ở ADC và thắng, với điểm đối đầu bằng 0, nhận `(1,50 + 0,25) × 1,05 = +1,84` sau khi làm tròn.

## 5. Bảng xếp hạng xuyên suốt

```text
Điểm BXH sau trận = Điểm BXH trước trận + Điểm trận
Điểm BXH sau buổi = Điểm BXH trước buổi + Tổng điểm các trận được chốt trong buổi
```

Ví dụ, điểm BXH trước buổi là **+0,77** và tổng điểm trận trong buổi là **−1,50**. Điểm BXH sau buổi là **−0,73**.

- **Buổi đầu ngày 10/12/2026** bắt đầu từ **0,00**. Mức cộng/trừ bằng tổng điểm đã chốt của hai trận. [Điểm BXH cuối buổi](lich-su-bang-xep-hang-lol.md#trận-vn2-1667767677) là mốc cho buổi tiếp theo. Với người mới, dùng điểm khởi tạo đã xác nhận hoặc **0,00** nếu chưa có điểm khởi tạo.
- **Từ buổi kế tiếp**, các trận được chấm theo thứ tự thi đấu. Sau mỗi trận, điểm và thứ hạng mới trở thành mốc trước trận cho trận kế tiếp. Tổng điểm cả buổi là tổng các mức cộng/trừ đã tính theo thứ tự đó.
- **Mỗi mã trận tính một lần**. Người tham gia một trận đã chốt được tăng số trận thêm 1. Người nghỉ giữ điểm và số trận hiện tại.
- **Bảng hiển thị** hạng, người chơi, số trận, điểm trước buổi, cộng/trừ buổi và điểm BXH. Hạng chữ và điểm từng trận nằm trong lịch sử theo ngày. Dưới 5 trận đã tính, gắn nhãn *tạm tính*. Xếp hạng theo điểm BXH và hiển thị hai chữ số thập phân.
- **Trận tính thử** giữ riêng khỏi sổ điểm. Khi sửa một trận đã xác nhận, tính lại theo thứ tự trận vì điểm và thứ hạng trước trận có thể ảnh hưởng các trận sau.
