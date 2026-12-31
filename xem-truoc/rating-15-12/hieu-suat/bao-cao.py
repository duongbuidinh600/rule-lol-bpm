from pathlib import Path
from html import escape
import json
base=Path(__file__).resolve().parent
data=json.loads((base/'ket-qua.json').read_text())
old,check,new=[data[k] for k in ('previous','floor','continuous')]
def fmt(x,d=2,signed=False):
    if x is None:return '—'
    if abs(x)<1e-8:x=0
    return ('+' if x>0 and signed else '')+format(x,',.'+str(d)+'f').translate(str.maketrans('.,-',',.−'))
def pt(x):
    if x is None:return '—'
    return '<span class="'+('up' if x>0 else 'down' if x<0 else '')+'">'+fmt(x,2,True)+'</span>'
def tab(cols,rows):
    return '<div class="wrap"><table><thead><tr>'+''.join('<th>'+t+'</th>' for t in cols.split('|'))+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(z)+'</td>' for z in row)+'</tr>' for row in rows)+'</tbody></table></div>'
def shift(n):
    if not n: return '—'
    return '<span class="'+('up">↑ ' if n>0 else 'down">↓ ')+str(abs(n))+'</span>'
def sortall(s):return sorted((p for p in s['board'] if p['n']),key=lambda p:p['rank'])
def matches(s,i):return [next((p for p in m if p['i']==i),None) for m in s['parts']]
def delta(p):return pt(p['delta']) if p else '—'
def prof(p):return f'<a href="#player{p["i"]}">{escape(p["name"])}</a>'
page='''<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BPM LoL · Rating theo hiệu suất</title>
<style>
:root{color-scheme:dark;scroll-padding-top:16px}*{box-sizing:border-box}body{background:#101318;color:#edeff5;font:15px/1.55 system-ui,sans-serif;margin:0;font-variant-numeric:tabular-nums}
main{max-width:1160px;padding:26px 24px 55px;margin:auto}header,nav,.cards{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}header{border-bottom:1px solid #343942;padding-bottom:17px}header b{letter-spacing:.085em;font-size:14px}a,summary{color:#d0baff;text-decoration:none;font-weight:650;cursor:pointer}a:hover,summary:hover{text-decoration:underline;color:white}h1,h2,h3,summary,header{user-select:none}h1,h2{letter-spacing:-.035em;line-height:1.15;margin:34px 0 12px}h1{font-size:clamp(30px,5vw,44px)}h2{font-size:25px}p,li{color:#c7cfdc;max-width:98ch}strong{color:#fff}small{color:#abb9ca;font-size:13px}.cards{margin:22px 0}.cards div,details,.wrap,aside{border-radius:14px;background:#1a1e26;border:1px solid #303640;overflow:hidden}.cards div{flex:1 1 210px;padding:16px;color:#ccd2df}.cards b{display:block;font-size:25px;color:#6cefd1}aside{padding:14px 18px;background:#1d202b;color:#d8dce8;border-left:3px solid #b799ff;margin:17px 0}
.wrap{overflow:auto;margin:15px 0}table{width:100%;white-space:nowrap;border-spacing:0;font-size:14px;text-align:right}th,td{padding:10px 12px;border-bottom:1px solid #30353f}th{font-weight:600;color:#c1c9d8;background:#252a34;font-size:13px}tr:last-child td{border-bottom:none}th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:#1e232d}tr:hover td{background:#272d39}.up{color:#60f2ba}.down{color:#ff8296}td b,.gold{color:#ffda72}details{margin:10px 0}summary{padding:14px 16px}summary small{padding-left:10px}.in{padding:0 16px 8px}details:target{border-color:#b699fa}details[open] summary{border-bottom:1px solid #383b48}code{color:#d6c4ff;font-size:14px}footer{margin-top:24px}
@media(max-width:680px){main{padding:16px 10px}td,th{padding:8px;font-size:13px}.in{padding:0 6px}.cards div{padding:10px 14px}.cards{gap:8px}.cards b{font-size:22px}nav{gap:11px;font-size:14px}summary{padding:12px}summary small{display:block;padding:5px 0 0 16px}}
</style></head><body><main id="top"><header><b>BPM LoL　 /　 BẢN XEM THỬ</b><nav><a href="#board">BXH</a><a href="#session">Từng buổi</a><a href="#people">Từng người</a><a href="#formula">Công thức</a></nav></header>
<h1>Rating theo điểm hiệu suất</h1>
<p>Hai buổi 10 và 15/12/2026 · 4 trận · 12 thành viên. Cả hai trận trong một buổi cùng dùng mốc đầu buổi. Chỉ chốt Rating và thứ hạng sau khi tính đủ các trận.</p>
<div class="cards"><div>Đổi thứ hạng<b>Sỹ Huy ↑1 · Sơn ↓1</b><small>10 người khác giữ nguyên vị trí</small></div><div>Tăng điểm nhiều nhất<b>Huy Hưng +3,23</b><small>Hạng 11, cách Đạt 1,10 điểm</small></div><div>Giảm điểm nhiều nhất<b>Dương −2,32</b><small>Giữ hạng 5, hơn VươngND 0,87 điểm</small></div></div>
<h2 id="board">So với BXH vừa rồi</h2><p>Chọn tên để xem từng trận. Hai cột điểm đều đã áp dụng hệ số tin cậy. Điểm cũ dùng hạng chữ đã chốt, điểm mới giữ phần lẻ của hiệu suất theo từng vị trí.</p>'''
ranked=sortall(new[1])
rows=[]
for p in ranked:
 i=p['i']; a=old[1]['board'][i]
 rows.append([prof(p),p['n'],a['rank'],p['rank'],shift(a['rank']-p['rank']),fmt(a['points']),'<b>'+fmt(p['points'])+'</b>',pt(p['points']-a['points'])])
page+=tab('Thành viên|Trận|Hạng cũ|Hạng mới|Đổi hạng|Điểm cũ|Điểm mới|Chênh',rows)
page+='<small>Tính từ số chưa làm tròn. Tổng hoặc hiệu có thể lệch 0,01 so với phép tính trên số hiển thị.</small><aside><strong>Hai lượt cần lưu ý ở trận 2 ngày 10/12</strong><br>Lux của Hùng đạt 49,3006/100, thuộc C theo ngưỡng hiện tại, trước đây chốt B. Lee Sin của Dương đạt 63,8365/100, thuộc B, trước đây chốt A. Bản thử dùng điểm tính lại và giữ nguyên sổ hạng chữ. <a href="#test">Xem đối chứng</a></aside>'
page+='<h2 id="session">Hai lần chốt bảng</h2><p>Điểm trận và điểm buổi được cộng vào Rating gốc. Cột cuối là điểm dùng để xếp hạng sau khi áp dụng hệ số tin cậy. Dấu gạch ngang ở cột trận nghĩa là vắng mặt.</p>'
for s in new:
 rows=[]
 for p in sortall(s):
  i=p['i'];ms=matches(s,i)
  rows.append([prof(p),p['rank'],fmt(p['start']),delta(ms[0]),delta(ms[1]),delta(p),fmt(p['r']),'<b>'+fmt(p['points'])+'</b>'])
 page+='<h3>'+s['date'][8:]+'/12　<small>'+s['ids'][0]+' · '+s['ids'][1]+'</small></h3>'+tab('Thành viên|Hạng cuối|Rating đầu|Trận 1|Trận 2|Tổng buổi|Rating cuối|Điểm BXH',rows)
page+='<h2 id="people">Chi tiết 40 lượt chơi</h2><p>Các khoản cá nhân, đối đầu, thắng thua đã nhân trọng số và hệ số vị trí. Tính thêm khoản cân chỉnh để được điểm trận mới. Cột bậc chỉ là số quy đổi từ hiệu suất, không phải hạng trên BXH.</p>'
for p in ranked:
 i=p['i'];rows=[];rows2=[]
 for o,s in zip(old,new):
  for k,(a,m) in enumerate(zip(matches(o,i),matches(s,i)),1):
   if m is None:continue
   label=s['date'][8:]+'/12 · T'+str(k)
   g=m['grade']
   if g!=m['band']:g='<b>'+g+' → '+m['band']+'</b>'
   rows.append([label,escape(m['champ']),m['role'],g,fmt(m['perf'],4)+('/100' if m['role'] in ['Rừng','Support'] else '/10'),fmt(m['g'],3),delta(a),delta(m)])
   rows2.append([label,m['rank'] or '—',escape(m['foe']),m['other'] or '—',*[pt(m[x]) for x in ['personal','duel','win','adjustment','delta']]])
 page+=f'<details id="player{i}"><summary>{p["rank"]}　{escape(p["name"])}<small>{p["n"]} trận　·　{fmt(p["points"])} điểm　·　{fmt(p["points"]-old[1]["board"][i]["points"],2,True)}</small></summary><div class="in">'
 page+=tab('Ngày · trận|Tướng|Vị trí|Hạng chữ|Hiệu suất|Bậc|± cũ|± mới',rows)+tab('Ngày · trận|Hạng đầu|Đối thủ|Hạng địch|Cá nhân|Đối đầu|Thắng thua|Cân chỉnh|± mới',rows2)+'</div></details>'
page+='<h2 id="formula">Công thức thử nghiệm</h2><p>Giữ nguyên các ngưỡng theo vị trí. Mỗi khoảng được quy đổi liên tục thành một bậc. Ví dụ khoảng B của Mid đi từ 4,10 đến sát 5,60. Mức 4,10 tương ứng 2,00 và 5,60 tương ứng 3,00. Cách này giữ khoảng cách giữa hai người cùng B và tránh bước nhảy lớn khi vừa vượt ngưỡng.</p>'
page+=tab('Mốc quy đổi|0 · D|1 · C|2 · B|3 · A|4 · A+|5 · S|6 · S+|7 · Tối đa',[[k if k!='lane' else 'Top / Mid / ADC',*[fmt(v,2) for v in vals]] for k,vals in data['cut'].items()])
page+='''<p><code>g = bậc dưới + (hiệu suất − ngưỡng dưới) / (ngưỡng trên − ngưỡng dưới)</code></p>
<p>Ví dụ Viktor của Huy Hưng nhận 5,0928/10, quy thành 2,662. Yone của Lâm nhận 4,2088/10, quy thành 2,073. Cả hai cùng hạng B ở bảng cũ. Dùng g ở cả phần cá nhân và đối đầu.</p>
<ol><li>R là Rating gốc đầu buổi. Trong 4 trận phân hạng, G và M lần lượt là trung bình g và R với 75% từ cả trận, 25% từ đội mình. Sau 4 trận chỉ dùng trung bình đội mình.</li>
<li>Cá nhân = [g − G − (R − M)/50] / 3. Đối đầu = [g − g đối thủ − (R − R đối thủ)/50] / 3. Mỗi giá trị giới hạn trong [−1, 1].</li>
<li>Khi một bên chưa xếp hạng đầu buổi, đối đầu bằng 0. Chênh từ 5 hạng, người trên chỉ có thể hòa hoặc mất điểm đối đầu, người dưới chỉ hòa hoặc được cộng. Khi hai ADC cách từ 5 hạng, giảm một nửa thưởng đối đầu của Support đi cùng ADC hạng cao và khoản trừ tương ứng của Support phía kia.</li>
<li>Thắng thua = 2 × (kết quả − E). Thắng tính 1, thua tính 0. E = 1 / (1 + 10<sup>((Rating trung bình địch − Rating trung bình đội mình)/200)</sup>).</li>
<li>Điểm thô = K × hệ số vị trí × (60% cá nhân + 25% đối đầu + 15% thắng thua). K = max(10, min(30, 120 / (n đầu buổi + 1))). K bằng 30 trong cả 4 trận. Top, Rừng, Mid ×1,05. ADC ×1,00. Support ×0,75.</li>
<li>Điểm trận = điểm thô − trung bình điểm thô của 10 người. Cuối buổi cộng tổng điểm các trận đã chơi vào R, cập nhật số trận n, tính điểm BXH = 1.000 + (R mới − 1.000) × n/(n+4). Người vắng giữ điểm. Xếp theo điểm chưa làm tròn.</li></ol>
<h2 id="test">Kiểm tra ảnh hưởng của hai lượt lệch hạng</h2>
<p>Bảng đối chứng dùng hạng chữ nguyên theo các ngưỡng hiện tại, chỉ khác hai lượt của Hùng và Dương so với bảng cũ. Cột cuối tách tác động riêng của việc dùng phần lẻ. Cả 12 thứ hạng ở bảng đối chứng trùng với bảng cũ.</p>'''
page+=tab('Thành viên|BXH cũ|Đối chứng|Hiệu suất liên tục|Mới − đối chứng',[[prof(p),fmt(old[1]['board'][p['i']]['points']),fmt(check[1]['board'][p['i']]['points']),fmt(p['points']),pt(p['points']-check[1]['board'][p['i']]['points'])] for p in ranked])
page+='<h3>Nguồn và giới hạn</h3><p>Ngày 10/12 tính lại từ thống kê cuối trận trong hai tệp ROFL theo luật hiện tại. Ngày 15/12 dùng 20 điểm đã lưu trong lịch sử. Mỗi trận được đối chiếu người chơi, tướng, đội, vị trí và thống kê. Đã kiểm tra đảo thứ tự hai trận không làm đổi BXH của mỗi buổi.</p><p>Điểm gốc đã chịu ảnh hưởng của kết quả đội. Phương án này chỉ thay cách quy đổi, chưa xử lý hoàn toàn ảnh hưởng đó. Các khoảng hiệu suất rộng hẹp khác nhau nên cùng một mức tăng điểm gốc có thể tạo thay đổi Rating khác nhau. Bốn trận chưa đủ để kết luận khả năng chia đội.</p><footer><a href="#top">↑ Về đầu trang</a></footer></main><script>function openPlayer(){const x=document.getElementById(location.hash.slice(1));if(x&&x.tagName==="DETAILS"){x.open=true;x.scrollIntoView()}}window.addEventListener("hashchange",openPlayer);openPlayer()</script></body></html>'
assert all(x['rank']==y['rank'] for x,y in zip(old[1]['board'],check[1]['board']))
assert page.count('<details')==12
(base/'preview.html').write_text(page)
