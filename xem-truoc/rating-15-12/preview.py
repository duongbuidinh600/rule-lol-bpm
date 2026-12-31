from pathlib import Path
import json
from decimal import Decimal, ROUND_HALF_UP
from html import escape
from statistics import mean
home=Path(__file__).resolve().parent
D,B=[json.loads((home/('ket-qua-'+v+'.json')).read_text()) for v in ['team','base']]
assert D['real']==B['real'] and D['logs']==B['logs'] and D['seed']==B['seed']==16122026 and D['nRuns']==B['nRuns']==2000
players=D['real']
names={x['i']:escape(x['name']) for x in players}
games=D['logs']
assert len(players)==12 and len(games)==4 and sum(p['games'] for p in players)==40
assert all(abs(sum(x['delta'] for x in m['players']))<1e-8 for m in games)
def f(n,d=2,sign=False):
 if n is None:return '—'
 n=Decimal(str(round(n,9))).quantize(Decimal(1).scaleb(-d),rounding=ROUND_HALF_UP)
 return ('+' if sign and n>0 else '')+format(n,',.'+str(d)+'f').translate(str.maketrans('.,-',',.−'))
def pts(n):
 return '—' if n is None else f'<span class="{"pos" if n>0 else "neg" if n<0 else ""}">{f(n,2,True)}</span>'
def pc(n):return f(n*100,1)+'%'
def table(labels,rows):
 return '<div class="scroll"><table><thead><tr>'+''.join('<th>'+t+'</th>' for t in labels.split('|'))+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(x)+'</td>' for x in r)+'</tr>' for r in rows)+'</tbody></table></div>'
s="""<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BPM LoL · Thử nghiệm Rating</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;scroll-padding-top:16px}body{margin:0;background:#0f1319;color:#f3f5ff;font:15px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1160px;margin:auto;padding:36px 24px 60px}header,nav,.legend{display:flex;gap:18px;align-items:center;flex-wrap:wrap}header{justify-content:space-between;border-bottom:1px solid #303743;padding-bottom:16px}
h1,h2,h3{line-height:1.2;letter-spacing:-.03em;user-select:none}h1{font-size:clamp(31px,5vw,50px);margin:36px 0 10px}h2{font-size:25px;margin:36px 0 14px}h3{margin:18px 0 6px}p,li{color:#c1c9d6;max-width:98ch}b,strong{color:#f7f7ff}
a,summary{color:#cebaff;cursor:pointer;text-decoration:none;font-weight:650}a:hover,summary:hover{color:white;text-decoration:underline}
.eyebrow{font-size:13px;font-weight:720;letter-spacing:.07em;text-transform:uppercase;color:#c5b1ff}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:24px}
.metrics div,details,aside,.scroll{border:1px solid #303743;background:#181d25;border-radius:15px;overflow:hidden}
.metrics div,aside{padding:17px 20px}.metrics div{color:#cbd3e1}.metrics strong{display:block;font-size:30px;color:#6df4d0;letter-spacing:-.02em}.metrics small,small{font-size:13px;color:#afbacd}
aside{margin-top:18px;border-left:3px solid #bb9dff;color:#d5dce9}
.scroll{overflow:auto}table{width:100%;text-align:right;border-spacing:0;white-space:nowrap;font-size:14px}th,td{padding:10px 12px;border-bottom:1px solid #2b3240}tr:last-child td{border-bottom:0}th{color:#b9c3d5;background:#222936;font-size:13px}th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:#1b212b}tr:hover td{background:#242d3a}td b{color:#ffda77}.pos{color:#64f5bf}.neg{color:#ff8197}
details{margin:10px 0}summary{padding:14px 18px}details[open] summary{border-bottom:1px solid #323b49}.pad{padding:0 18px 18px}.pad .scroll{margin-top:15px}details:target{border-color:#c0a0ff}summary small{padding-left:10px;font-weight:400}.legend{font-size:14px;margin-top:18px}svg{width:100%;display:block}code{font-size:14px;color:#d4bdff;white-space:normal;overflow-wrap:anywhere}footer{margin-top:34px}li{margin-bottom:8px}
@media(max-width:680px){main{padding:18px 12px}.metrics{grid-template-columns:1fr}.metrics div{padding:12px 16px}.metrics strong{font-size:23px}th,td{padding:8px}.pad{padding:0 8px 12px}summary{padding:12px}nav{gap:12px}.legend{gap:9px;font-size:12px}}
</style>
<main id="top"><header><span class="eyebrow">BPM LoL　 /　 Bản thử 15.12.2026</span><nav><a href="#rank">Xếp hạng</a><a href="#sim">Mô phỏng</a><a href="#rule">Công thức</a><a href="#audit">Từng trận</a></nav></header>
<h1>Rating có giúp chia đội cân hơn?</h1>
<p>Tính lại 4 trận đã chốt, sau đó thử thêm 30 buổi. Mỗi kịch bản được lặp 2.000 lần. Các con số dưới đây chỉ dùng để đối chiếu, chưa đưa vào BXH chính thức.</p>
<div class="metrics"><div>Buổi cân bằng khi trình độ ổn định<strong>62,2% → 64,4%</strong><small>Xác suất thắng mỗi đội từ 40% đến 60%</small></div><div>Bất lợi của người giỏi ít chơi<strong>5,59 → 1,00 bậc</strong><small>Hai người ngang sức, tham gia 6 và 26 buổi</small></div><div>Thời gian trở lại nhóm đầu<strong>16 → 14 buổi</strong><small>Trung vị để giữ top 4 trong 3 buổi liên tiếp</small></div></div>
<h2 id="rank">01　Bốn trận đã chốt</h2>
<p>Chọn tên để xem cách tính từng trận. Hai cột mỗi ngày ghi mức thay đổi Rating theo thứ tự thi đấu. Dấu gạch ngang là vắng mặt. Tất cả 12 người đều đang phân hạng.</p>"""
rows=[]
for p in players:
 i=p['i']
 diff=p['rank']-p['newRank']
 mark=f'<span class="pos">↑ {diff}</span>' if diff>0 else f'<span class="neg">↓ {abs(diff)}</span>' if diff<0 else '·'
 rows.append([f'<a href="#p{i}">{names[i]}</a>',p['games'],p['rank'],f(p['score']),*[pts(x) for x in p['trail']],'<b>'+f(p['rating'])+'</b>',p['newRank'],mark])
s+=table('Người chơi|Trận|Hạng cũ|Điểm cũ|10/12 · T1|10/12 · T2|15/12 · T1|15/12 · T2|Rating|Hạng mới|Đổi',rows)
s+="""
<p><small>Tính với số chưa làm tròn rồi hiển thị hai chữ số thập phân. Tổng các số hiển thị có thể lệch 0,01. Điểm cũ và Rating khác thang đo nên cần so thứ hạng.</small></p>
<aside><strong>Thử chia buổi tiếp theo với đúng 10 người ngày 15/12</strong><br>Giữ nguyên suất Xanh 1 · 4 · 6 · 7 · 10 và Đỏ 2 · 3 · 5 · 8 · 9 trong 10 người. Chưa gán vai trò.</aside><br>"""
ids=[x['i'] for x in games[-1]['players']]
rows=[]
for label,key in [('BXH cũ','rank'),('Rating','newRank')]:
 ps=[names[x['i']] for x in sorted(players,key=lambda p:p[key]) if x['i'] in ids]
 rows.append([label,*[' · '.join(ps[j-1] for j in team) for team in [[1,4,6,7,10],[2,3,5,8,9]]]])
s+=table('Cách xếp|Đội Xanh|Đội Đỏ',rows)
s+="""
<h2 id="sim">02　Thử thêm 30 buổi</h2>
<p>Chỉ số chính là tỷ lệ buổi có xác suất thắng mỗi đội trong khoảng 40–60%, tính từ năng lực giả lập độc lập trước khi đấu. Mỗi phương án tự xếp người theo BXH của mình. Cùng một lượt thử dùng chung người tham gia, phong độ và yếu tố ngẫu nhiên.</p>
<p><b>Rating ban đầu</b> dùng K từ 30 xuống 18. <b>Rating đề xuất</b> giảm K xuống 10 và đổi mốc so sánh cá nhân sau 4 trận. Hai bản giống nhau trong 4 trận thật.</p>"""
scenarios={
'stable':('Trình độ ổn định','Gán ngẫu nhiên 12 mức năng lực cố định, độc lập với thứ hạng hiện tại.'),
'anchor':('Bám sát 4 trận thật','Xếp năng lực theo hạng chữ trung bình của mỗi người trong 4 trận đã chơi, thêm nhiễu chuẩn độ lệch 0,85 trước khi sắp xếp. Đây là một giả định về nhóm.'),
'rare':('Người giỏi ít chơi','Hai người cùng năng lực ở nhóm đầu, tham gia 6 và 26 buổi. Đo chênh lệch thứ hạng cuối kỳ theo thứ tự người chơi ít trừ người chơi nhiều.'),
'mid':('Người trung bình ít chơi','Hai người cùng năng lực trung bình, tham gia 6 và 26 buổi. Giá trị âm nghĩa là người ít chơi đứng cao hơn.'),
'rise':('Người cuối tiến bộ mạnh','Người yếu nhất chơi đủ, từ buổi 11 tăng lên mức mạnh thứ ba và duy trì đến hết buổi 30. Đây là tình huống giả lập, không dự báo riêng cho MinhNC.'),
'noise':('Phong độ thất thường','Tăng độ lệch chuẩn phong độ từ 1,2 lên 2,1. Tính ngẫu nhiên cao khiến xác suất thắng tự tiến gần 50% hơn. Chỉ so trong cùng kịch bản.'),
'neutral':('Bỏ thưởng thắng khi tạo hạng chữ','Bỏ phần ±0,85 khi sinh hạng chữ. Thắng thua vẫn ảnh hưởng trực tiếp tới cả hai công thức.')}
def comp(k):
 a,b=D['experiments'][k],B['experiments'][k]
 assert a['summaries'][0]==b['summaries'][0] and a['summaries'][2]==b['summaries'][2]
 return [a['summaries'][0],b['summaries'][1],a['summaries'][1],a['summaries'][2]]
rows=[]
for k,(label,desc) in scenarios.items():
 c=comp(k)
 diff=D['experiments'][k]['paired']
 rows.append([f'<a href="#{k}">{label}</a>',pc(c[3]['fair']),pc(c[0]['fair']),pc(c[1]['fair']),'<b>'+pc(c[2]['fair'])+'</b>',pts(100*diff['mean'])+' ± '+f(100*diff['ci'])])
s+=table('Kịch bản|Bốc thăm|BXH cũ|Rating ban đầu|Rating đề xuất|Chênh so với cũ (điểm %)',rows)
s+='<p><small>± là biên sai số Monte Carlo xấp xỉ 95% của chênh lệch theo cặp trên 2.000 lượt. Biên này chỉ phản ánh ngẫu nhiên khi chạy mô phỏng, chưa bao gồm độ sai của giả định.</small></p>'
s+='<aside><b>Đánh đổi cần lưu ý</b>　Trong kịch bản ổn định, sai số hạng trung bình cuối kỳ tăng từ 0,85 lên 0,91 bậc. Khi bỏ thưởng thắng trong hạng chữ, lợi thế chia đội gần như biến mất. Lý do đáng thử nhất là giảm thiệt cho người giỏi ít tham gia.</aside><h3>Xem diễn biến theo buổi</h3>'
labels=['BXH cũ','Rating ban đầu','Rating đề xuất','Bốc thăm']
colors=['#ffc771','#bc9dff','#54efd2','#8893aa']
for k,(label,desc) in scenarios.items():
 e,b=D['experiments'][k],B['experiments'][k]
 s+=f'<details id="{k}" {"open" if k=="stable" else ""}><summary>{label}</summary><div class="pad"><p>{desc}</p>'
 s+='<div class="legend">'+''.join(f'<span style="color:{col}">━ {name}</span>' for col,name in zip(colors,labels))+'</div>'
 s+=f'<svg viewBox="0 0 800 232" role="img" aria-label="Tỷ lệ buổi cân bằng qua 30 buổi, {label}">'
 for tick in range(20,101,20):
  y=210-tick*1.9
  s+=f'<path d="M55 {y}H780" stroke="#313b47"/><text x="3" y="{y+5}" fill="#b1bed1" font-size="14">{tick}%</text>'
 for d in [1,5,10,15,20,25,30]:
  s+=f'<text x="{55+25*(d-1)}" y="219" text-anchor="middle" fill="#b1bed1" font-size="14">{d}</text>'
 for (a,h),col in zip([(e,0),(b,1),(e,1),(e,2)],colors):
  coords=' '.join(f'{55+25*d},{210-190*row[h]["fair"]:.2f}' for d,row in enumerate(a['curves']))
  s+=f'<polyline points="{coords}" fill="none" stroke="{col}" stroke-width="{3.3 if col==colors[2] else 2.3}" stroke-linejoin="round"/>'
 s+='</svg>'
 s+=table('Cách xếp|Cả 30 buổi|10 buổi cuối|Độ lệch khỏi 50% (điểm %)|Sai số hạng cuối kỳ',[[name,pc(x['fair']),pc(x['last']),f(100*x['edge']),f(x['mae']) if j<3 and k not in ['rare','mid'] else '—'] for j,(name,x) in enumerate(zip(labels,comp(k)))])
 if 'gap' in e:
  rows=[]
  for name,(a,h) in zip(labels,[(e,0),(b,1),(e,1)]):
   last=a['curves'][-1][h]
   rows.append([name,f(last['rare']),f(last['regular']),f(a['gap'][h]['mean'],2,True),f(a['gap'][h]['abs'])])
  s+=table('Cách xếp|Hạng TB · 6 buổi|Hạng TB · 26 buổi|Chênh TB|Chênh tuyệt đối TB',rows)
 if 'recovery' in e:
  s+='<p>Đếm từ buổi tiến bộ đầu tiên tới khi xếp top 4 trong 3 buổi liên tiếp, tính cả buổi thứ ba. Trường hợp chưa đạt được giữ trong mẫu.</p>'
  s+=table('Cách xếp|Trung vị|Đạt trong 5 buổi|Chưa đạt sau 20 buổi',[[name,str(x['median'])+' buổi',pc(x['by5']),pc(x['never'])] for name,x in zip(labels,[e['recovery'][0],b['recovery'][1],e['recovery'][1]])])
 s+='</div></details>'
s+="""
<details><summary>Giả định và cách kiểm tra</summary><div class="pad">
<p>Mỗi lượt bắt đầu từ hai BXH sau 4 trận thật. Mỗi buổi chọn 10/12 người, sắp lại theo thứ hạng trong nhóm rồi chia theo suất cố định. Nếu bằng điểm, ưu tiên thứ tự của danh sách gốc. Chơi hai trận giữ cùng đội, đổi bên, cập nhật điểm sau mỗi trận. Vị trí mô phỏng được xáo ngẫu nhiên để xác định đối thủ cùng vị trí và hệ số theo luật cũ.</p>
<p>12 mức năng lực ẩn từ −1,375 đến +1,375, cách nhau 0,25. Mỗi trận, phong độ bằng năng lực cộng nhiễu chuẩn độ lệch 1,2. Đội Xanh thắng nếu tổng phong độ Xanh trừ Đỏ cộng nhiễu chuẩn độ lệch 3,5 lớn hơn 0. Xác suất thắng trước trận là Φ của chênh lệch tổng năng lực chia cho √(10σ² + 3,5²), với Φ là hàm phân phối chuẩn tích lũy và σ là độ lệch phong độ.</p>
<p>Hạng chữ giả lập bằng cách làm tròn 2,72 + 0,78 × phong độ + 0,85 khi thắng hoặc −0,85 khi thua + nhiễu chuẩn độ lệch 0,55, rồi giới hạn từ 0 đến 6. Mọi nhiễu đều có trung bình 0. Không tạo lại từng chỉ số replay hoặc sở trường đi đường. Kịch bản 12 người ngang nhau trả về 100% buổi cân bằng cho mọi phương án theo định nghĩa.</p>
<p>Luật cũ dùng mức cơ sở, thắng thua, đối đầu, hệ số vai trò và giới hạn ±2,50. Giữ nguyên điểm chốt 10/12, đối chiếu từng mức cộng trừ 15/12 và BXH của cả 12 người. Khi mô phỏng, dùng luật hiện hành cho tất cả trận tiếp theo. Sai số hạng là trung bình trị tuyệt đối của khoảng cách giữa hạng dự đoán và hạng năng lực ẩn cuối buổi 30. Bỏ chỉ số này khi có đồng hạng năng lực.</p>
<p>Đã thử nhiều mức K và cách phản ứng với phong độ trên bộ số ngẫu nhiên 15122026. Bảng trên so sánh bản ban đầu và bản đề xuất trên bộ số độc lập 16122026. Cả hai vẫn dựa vào cùng mô hình giả lập. Bốn trận chưa đủ để kiểm chứng dự báo thực tế.</p></div></details>
<h2 id="rule">03　Công thức đề xuất</h2>
<p>Bắt đầu ở 1.000. Vắng giữ nguyên, dưới 5 trận là tạm tính. Cộng hai mức thay đổi theo đúng thứ tự trong buổi. Tất cả cùng dùng Rating trước khi trận bắt đầu.</p>
<aside><strong>Điểm thô = K × (0,60 × P + 0,25 × D + 0,15 × W)</strong><br>
<strong>Rating mới = Rating trước trận + điểm thô − trung bình điểm thô của 10 người</strong><br>
Khoản cân chỉnh cuối cùng giữ tổng điểm không đổi. Người vắng không tham gia cân chỉnh. K là tốc độ điều chỉnh, không phải trần điểm.</aside>
<p>Giữ hạng chữ đã chấm theo vị trí. Quy đổi D, C, B, A, A+, S, S+ lần lượt thành 0, 1, 2, 3, 4, 5, 6. Dùng chênh Rating để đặt kỳ vọng, bỏ thưởng phạt riêng theo top và hệ số vai trò sau khi có hạng chữ.</p>
<ol>
<li><b>K</b> = max(10, min(30, 120 / n)), trong đó n là số thứ tự trận cá nhân, tính cả trận đang chấm. Trận 1–4 dùng 30, trận 5 dùng 24, trận 6 dùng 20, từ trận 12 dùng 10.</li>
<li><b>P · Cá nhân</b> = giới hạn [(g − G − (R − M) / 50) / 3] trong [−1, 1]. g và R là bậc chữ và Rating của người chơi. Trong 4 trận đầu, G và M lần lượt là trung bình bậc và Rating của cả trận nhân 75% cộng trung bình đội mình nhân 25%. Sau đó dùng trung bình đội mình, tính cả bản thân. Người chơi tốt hơn kỳ vọng được cộng phần cá nhân.</li>
<li><b>D · Đối đầu</b> = giới hạn [(g − g đối thủ − (R − R đối thủ) / 50) / 3] trong [−1, 1]. Ghép theo vị trí thực tế. Nếu một bên chưa từng chơi, D = 0. Nếu cách nhau từ 5 hạng trên BXH, người trên chỉ nhận D ≤ 0, người dưới chỉ nhận D ≥ 0. Quy tắc này chỉ áp dụng cho phần đối đầu.</li>
<li><b>W · Kết quả</b> = 2 × (kết quả − E), thắng tính 1, thua tính 0. E = 1 / (1 + 10<sup>((Rating TB địch − Rating TB đội mình) / 200)</sup>). Đội bị đánh giá thấp thắng sẽ nhận nhiều hơn.</li>
</ol><p>Các mốc 50 và 200 cùng trọng số là tham số thử nghiệm của BPM LoL. Hạng chữ có thể đã phản ánh thắng thua nên mức ảnh hưởng thực tế của kết quả có thể cao hơn 15%. Bản ban đầu giữ mốc 75/25 suốt và dùng K lần lượt 30, 24, 20, 18 cho trận 1–4, 5–10, 11–20 và từ 21.</p>
<h2 id="audit">04　Chi tiết từng người</h2>
<p>Các cột cá nhân, đối đầu và kết quả đã nhân trọng số và K. Cộng cả ba với cân chỉnh để ra biến động trận. Chọn tên để mở bảng.</p>"""
for j,m in enumerate(games):
 s+=f'<small>T{j+1}　{m["date"][8:]}/12　{m["id"]}　·　Đội {"Xanh" if m["win"] else "Đỏ"} thắng</small><br>'
for p in players:
 i=p['i']
 rows=[]
 for j,m in enumerate(games):
  for h,x in enumerate(m['players']):
   if x['i']!=i:continue
   assert abs(x['delta']-sum(x[z] for z in ['P','D','W','correction']))<1e-7
   assert abs(x['after']-x['pre']-x['delta'])<1e-7
   rows.append([f'T{j+1} · '+x['champ'],x['role'],names[x['foe']],x['grade'],'Thắng' if (h<5)==m['win'] else 'Thua',pts(x['oldDelta']),f(x['pre']),*[pts(x[z]) for z in ['P','D','W','correction','delta']],'<b>'+f(x['after'])+'</b>'])
 s+=f'<details id="p{i}"><summary>{p["newRank"]}　{names[i]}<small>{p["games"]} trận　·　{f(p["rating"])}</small></summary><div class="pad">'+table('Trận|Vị trí|Đối thủ|Bậc|Kết quả|Điểm cũ ±|Trước|Cá nhân|Đối đầu|Kết quả ±|Cân chỉnh|Δ Rating|Sau',rows)+'</div></details>'
s+='<footer><a href="#top">↑ Về đầu trang</a></footer></main><script>function focusRow(){const t=document.getElementById(location.hash.slice(1));if(t&&t.tagName==="DETAILS"){t.open=true;t.scrollIntoView()}}window.addEventListener("hashchange",focusRow);focusRow()</script></html>'
assert all(e['fair']==1 for e in D['experiments']['equal']['summaries'])
assert s.count('<details id="p')==12 and s.count('<svg ')==7
(home/'preview.html').write_text(s)
