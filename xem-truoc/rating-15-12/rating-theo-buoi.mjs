// Bản thử Rating. Chạy node rating-theo-buoi.mjs để tạo báo cáo ngoại tuyến.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const {people,games} = JSON.parse(readFileSync(file('du-lieu.json'),'utf8'));
const roles = {Top:1.05,'Rừng':1.05,Mid:1.05,ADC:1,Support:.75};
const grade = ['D','C','B','A','A+','S','S+'];
const sum = xs => xs.reduce((a,b)=>a+b,0);
const avg = xs => sum(xs)/xs.length;
const clamp = x => Math.max(-1, Math.min(1,x));
const display = p => 1000+(p.r-1000)*p.n/(p.n+4);
const initial = people.map(({name})=>({name,r:1000,n:0,rank:null}));
function scoreGame(before, game){
  const ps=game.players.map(p=>({...p,...before[p.i],g:grade.indexOf(p.grade)}));
  assert.equal(new Set(ps.map(p=>p.i)).size,10);
  assert(ps.every(p=>p.g>=0 && roles[p.role]));
  const sides=[ps.slice(0,5),ps.slice(5)];
  const teams=sides.map(side=>({r:avg(side.map(p=>p.r)),g:avg(side.map(p=>p.g))}));
  const scores=ps.map((p,k)=>{
    const t=Number(k>=5), own=teams[t], other=teams[1-t];
    const foe=sides[1-t].find(x=>x.role===p.role);
    const w=p.n<4?.25:1;
    const reference=key=>w*own[key]+(1-w)*(own[key]+other[key])/2;
    const personal=clamp((p.g-reference('g')-(p.r-reference('r'))/50)/3);
    let duel=0;
    if(p.rank && foe.rank){
      duel=clamp((p.g-foe.g-(p.r-foe.r)/50)/3);
      if(foe.rank-p.rank>=5)duel=Math.min(0,duel);
      if(p.rank-foe.rank>=5)duel=Math.max(0,duel);
      if(p.role==='Support'){
        const adc=sides.map(side=>side.find(x=>x.role==='ADC').rank);
        const gap=adc[1-t]-adc[t];
        if(adc.every(Boolean)&&Math.abs(gap)>=5&&duel*gap>0)duel*=.5;
      }
    }
    const chance=1/(1+10**((other.r-own.r)/200));
    const result=2*(Number(game.win===(t===0))-chance);
    const K=Math.max(10,Math.min(30,120/(p.n+1)))*roles[p.role];
    return {i:p.i,foe:foe.name,rank:p.rank,other:foe.rank,grade:p.grade,champ:p.champ,
      duel:K*.25*duel,raw:K*(.60*personal+.25*duel+.15*result)};
  });
  const offset=avg(scores.map(x=>x.raw));
  return scores.map(x=>({...x,delta:x.raw-offset}));
}
// Chỉ tính điểm từng trận khi chưa chốt. Cập nhật Rating và thứ hạng duy nhất tại đây.
function closeSession(before, matches){
  const parts=matches.map(game=>scoreGame(before,game));
  const after=before.map((p,i)=>{
    const xs=parts.flat().filter(x=>x.i===i);
    return {...p,r:p.r+sum(xs.map(x=>x.delta)),n:p.n+xs.length};
  });
  for(const p of after)if(p.n)p.rank=1+after.filter(q=>q.n&&display(q)>display(p)+1e-9).length;
  assert(Math.abs(sum(after.map(p=>p.r))-1000*people.length)<1e-7);
  return {parts,after};
}
const sessions=[...new Set(games.map(m=>m.date))].sort().map(d=>games.filter(m=>m.date===d));
let state=initial;
const lines=['# BPM LoL · Rating cuối buổi','','Bản xem thử cho 4 trận ngày 10 và 15/12/2026. Mốc chấm điểm là BXH đã chốt gần nhất trước buổi. Mỗi trận dùng đội, tướng, vị trí, hạng chữ và kết quả thực tế của trận đó. Chỉ khi kết thúc buổi mới cộng tổng điểm, cập nhật số trận, áp dụng hệ số tin cậy và xếp hạng một lần.','','Giữ tỷ trọng 60% cá nhân, 25% đối đầu và 15% kết quả. Giữ hệ số vị trí và điều chỉnh kèo đường dưới. Rating gốc dùng để tính kỳ vọng. Điểm xếp hạng bằng 1.000 + (Rating gốc − 1.000) × số trận / (số trận + 4). Vì thế mức thay đổi điểm xếp hạng có thể khác tổng điểm Rating gốc. Số liệu chỉ làm tròn khi hiển thị.'];
const f=(v,sign=false)=>v==null?'—':(sign&&v>1e-9?'+':'')+v.toLocaleString('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2});
const name=p=>p.name==='Vương'?'VươngND':p.name;
for(const ms of sessions){
  const before=state.map(p=>Object.freeze({...p}));
  const {parts,after}=closeSession(before,ms);
  assert.deepEqual(after,closeSession(before,[...ms].reverse()).after);
  if(before.every(p=>!p.n))assert(parts.flat().every(x=>x.duel===0));
  const date=ms[0].date.slice(5).split('-').reverse().join('/');
  lines.push('','## Buổi '+date,'',ms.map((m,j)=>'Trận '+(j+1)+' · '+m.id).join('　|　'),'',
    '| Hạng cuối | Người chơi | Hạng đầu | Rating gốc đầu | Trận 1 | Trận 2 | Tổng buổi | Rating gốc cuối | Điểm xếp hạng |',
    '|---:|---|---:|---:|---:|---:|---:|---:|---:|');
  for(const i of after.map((_,i)=>i).filter(i=>after[i].n).sort((a,b)=>after[a].rank-after[b].rank)){
    const a=before[i],b=after[i],xs=parts.map(ps=>ps.find(x=>x.i===i));
    const row=[b.rank,name(b),a.rank??'—',f(a.r),...xs.map(x=>x?x.grade+' / '+f(x.delta,true):'—'),a.n===b.n?'—':f(b.r-a.r,true),f(b.r),f(display(b))];
    lines.push('| '+row.join(' | ')+' |');
  }
  lines.push('','### Đối đầu của Lâm','','| Trận | Tướng | Hạng đầu buổi | Đối thủ | Hạng đối thủ đầu buổi | Riêng phần đối đầu | Tổng điểm trận |','|---|---|---:|---|---:|---:|---:|');
  parts.forEach((ps,j)=>{
    const x=ps.find(p=>before[p.i].name==='Lâm');
    if(x)lines.push('| '+[j+1,x.champ,x.rank??'—',x.foe,x.other??'—',f(x.duel,true),f(x.delta,true)].join(' | ')+' |');
  });
  state=after;
}
assert.deepEqual(state.map(p=>p.n),people.map(p=>p.games));
writeFileSync(file('rating-theo-buoi.md'),lines.join('\n')+'\n');
