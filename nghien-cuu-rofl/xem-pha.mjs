// Print a review sheet. The scan does not assume that nearby kills share a location.
import {readFileSync,statSync} from 'node:fs'
import {analyze} from './doc-replay.mjs'

function clock(ms) {
  const tenths=Math.round(ms/100)
  return String(Math.floor(tenths/600)).padStart(2,'0')+':'+
    String(Math.floor(tenths/10)%60).padStart(2,'0')+','+tenths%10
}

function review(game) {
  const out=['# Mốc xem lại Support','',
    'Bản '+game.version+' · '+clock(game.durationMs)+' · '+game.kills.length+' mạng · '+game.blocks+' gói trong luồng trận đấu.',
    '', 'K/D/A và lượt tham gia hạ gục trước phút 15 khớp thống kê của 10 người. Mốc kỹ năng và mục tiêu là suy luận thử nghiệm. Không dùng báo cáo để trừ điểm.','']
  for (const p of game.players.filter(x=>['SUPPORT','UTILITY'].includes(x.role))) {
    out.push('## '+p.champion+' · '+p.kda.join('/'),'',
      '| Chiêu | Mốc nhận diện | Tổng cuối trận |','|---|---:|---:|')
    for (const slot of 'QWER') out.push('| '+slot+' | '+(p.coverage?.[slot]?.observed??'Chưa đọc')+' | '+p.totals[slot]+' |')
    if(!p.coverage){out.push('');continue}
    if(p.champion==='Swain') out.push('','R gồm cả kích hoạt và dấu hiệu tái kích hoạt R2.')
    const ultimate=p.casts.filter(c=>c.slot==='R')
    out.push('','**Mốc nghi là R**','',ultimate.map(c=>clock(c.ms)+(c.candidateTargets?.length?' ('+c.candidateTargets.join(', ')+')':'')).join(' · ')||'Chưa tìm thấy','')
    if(p.champion==='Morgana') {
      out.push('**Mốc E và người có thể nhận khiên**','','Chỉ hiện tên khi hai tín hiệu cùng khớp.','')
      for(const e of p.casts.filter(c=>c.slot==='E')) out.push('- '+clock(e.ms)+' · '+(e.candidateTargets.join(', ')||'Chưa rõ'))
      out.push('')
    }
    if(!p.level6Ms || !ultimate.length || !p.coverage.Q) continue
    out.push('**Các đoạn nên xem lại khi chưa thấy R**','',
      'Chọn mốc Support tham gia hạ gục hoặc đồng đội nằm xuống. Chỉ xét khi đã thấy R trước đó, Support có vẻ còn sống và dùng chiêu khác trong 8 giây trước. Mốc R gần nhất cách ít nhất 90 giây và không thấy R trong 5 giây tiếp theo. Đây chỉ là bộ lọc tìm đoạn replay. Chưa xác định hồi chiêu, khoảng cách hay cơ hội mở. Đồng đội có thể đang ở khu vực khác.','',
      '| Xem từ | Mốc | Sự kiện | R trước đó | Kỹ năng trong 8 giây trước |','|---|---|---|---|---|')
    let count=0
    for(const k of game.kills) {
      const t=k.ms
      const ally=game.players.some(a=>a.team===p.team && a.champion===k.victim && a!==p)
      if(t<p.level6Ms || !(ally || k.killer===p.champion || k.assists.includes(p.champion))) continue
      if(p.dead.some(d=>d.from<=t && (d.to===null || d.to>t))) continue
      const prev=ultimate.filter(c=>c.ms<=t+5000).at(-1)
      const recent=p.casts.filter(c=>c.ms>=t-8000 && c.ms<=t && c.slot[0]!=='R')
      if(!prev || t-prev.ms<90000 || !recent.length) continue
      count++
      out.push('| '+[clock(t-10000),clock(t),(ally?'Mất đồng đội ':'Tham gia hạ ')+k.victim,clock(prev.ms),recent.map(c=>c.slot).join(' · ')].join(' | ')+' |')
    }
    if(!count) out.push('| — | — | — | — | — |')
    out.push('')
  }
  out.push('## Nhật ký hạ gục toàn bản đồ','','Hai mạng gần nhau có thể ở hai khu vực khác nhau.','','| Thời điểm | Hạ gục | Nạn nhân | Hỗ trợ |','|---|---|---|---|')
  for(const k of game.kills) out.push('| '+[clock(k.ms),k.killer,k.victim,k.assists.join(', ')||'—'].join(' | ')+' |')
  return out.join('\n')
}

try {
  const file=process.argv[2]
  if(!file || statSync(file).size>268435456) throw Error('Cần một file ROFL tối đa 256 MiB')
  console.log(review(analyze(readFileSync(file))))
} catch(e) {console.error(e.message);process.exitCode=1}
