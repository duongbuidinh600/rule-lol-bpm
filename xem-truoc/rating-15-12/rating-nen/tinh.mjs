// Bản thử Rating. Chạy node tinh.mjs để tạo ket-qua.json. Không kết nối website.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const file = name => new URL(name, import.meta.url);
const {people,games} = JSON.parse(readFileSync(file('diem.json'),'utf8'));
const roles = {Top:1.05,'Rừng':1.05,Mid:1.05,ADC:1,Support:.75};
const grade = ['D','C','B','A','A+','S','S+'];
const sum = xs => xs.reduce((a,b)=>a+b,0);
const avg = xs => sum(xs)/xs.length;
const clamp = x => Math.max(-1, Math.min(1,x));
const tiers=JSON.parse(readFileSync(file('danh-gia.json'),'utf8'));
const weights=[.4,.3,.15,.1,.05];
const values={S:1030,A:1010,B:990,C:970};
const profile=name=>tiers.members[name==='Vương'?'VươngND':name];
assert.equal(Object.keys(tiers.members).length,12);
for(const {name} of people){
  const a=profile(name);
  assert(a.length===5 && a.every(r=>values[r]));
}
const estimate=name=>sum(profile(name).map(t=>values[t]).sort((a,b)=>b-a).map((x,k)=>x*weights[k]));
const display=p=>p.direct?p.r:(4*p.base+p.n*p.r)/(4+p.n);


const cut={
  lane:[0,2.60,4.10,5.60,6.30,6.80,7.90,10],
  Support:[0,46.8,52.8,60.5,63.7,66.6,68.5,100],
  'Rừng':[0,39.3,53.5,64.6,66.8,69.6,71.7,100]
};
function convert(p){
  const levels=cut[p.role]??cut.lane;
  const v=p.perf;
  assert(Number.isFinite(v)&&v>=0&&v<=levels.at(-1));
  const j=Math.min(6, levels.findLastIndex(x=>x<=v));
  const within=(v-levels[j])/(levels[j+1]-levels[j]);
  return {band:grade[j],continuous:j+within,floor:j,previous:grade.indexOf(p.grade)};
}
// Cả 24 điểm gốc của Top, Mid và ADC đều nằm trong (0,10), nên có thể
// thay riêng số hạng chênh lệch mạng mà không mất phần vượt ngưỡng.
function scoreGame(before, game, coefficient){
  const [blue, red]=game.kills;
  const lead=(blue-red)/(blue+red+10);
  const ps=game.players.map((p,k)=>{
    const lane=!(p.role in cut);
    if(lane)assert(p.perf>0&&p.perf<10);
    const change=lane?(coefficient-2.62)*lead*(k<5?1:-1):0;
    const perf=lane?Math.max(0,Math.min(10,p.perf+change)):p.perf;
    const g=convert({...p,perf}).continuous;
    return {...p,...before[p.i],perf,g};
  });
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
      role:p.role,perf:p.perf,band:convert(p).band,g:p.g,src:p.source,
      personal:K*.60*personal,win:K*.15*result, 
      duel:K*.25*duel,raw:K*(.60*personal+.25*duel+.15*result)};
  });
  const offset=avg(scores.map(x=>x.raw));
  return scores.map(x=>({...x,adjustment:-offset,delta:x.raw-offset}));
}
// Chỉ tính điểm từng trận khi chưa chốt. Cập nhật Rating và thứ hạng duy nhất tại đây.
function closeSession(before, matches, coefficient){
  const parts=matches.map(game=>scoreGame(before,game,coefficient));
  const after=before.map((p,i)=>{
    const xs=parts.flat().filter(x=>x.i===i);
    const n=p.n+xs.length;
    const factor=p.direct?n/(n+4):1;
    return {...p,r:p.r+factor*sum(xs.map(x=>x.delta)),n};
  });
  for(const p of after)if(p.n)p.rank=1+after.filter(q=>q.n&&display(q)>display(p)+1e-9).length;
  if(!before[0].direct)assert(Math.abs(sum(after.map(p=>p.r))-1000*people.length)<1e-7);
  return {parts,after};
}
const sessions=[...new Set(games.map(m=>m.date))].sort().map(d=>games.filter(m=>m.date===d));
// alpha = 0 tái hiện chính xác BXH 1,31 trước thử nghiệm. 1 dùng đủ thang điểm nền.
function replay(alpha,direct=false){
  let before=people.map(({name})=>{const base=1000+alpha*(estimate(name)-1000);return {name,r:direct?base:1000,n:0,rank:null,base,direct}});
  return sessions.map((matches,j)=>{
    const start=before.map(p=>Object.freeze({...p}));
    const {after,parts}=closeSession(start,matches,1.31);
    assert.deepEqual(after,closeSession(start,[...matches].reverse(),1.31).after);
    for(const part of parts){
      assert(Math.abs(sum(part.map(x=>x.delta)))<1e-9);
      for(const x of part){
        assert.equal(x.rank,start[x.i].rank);
        if(!x.rank||!x.other)assert.equal(x.duel,0);
      }
    }
    const board=after.map((a,i)=>{
      const b=start[i], delta=a.r-b.r;
      const played=parts.flat().filter(x=>x.i===i);
      assert.equal(a.n,b.n+played.length);
      const raw=sum(played.map(x=>x.delta));
      assert(Math.abs(delta-raw*(direct?a.n/(a.n+4):1))<1e-8);
      if(direct)assert(Math.sign(raw)===Math.sign(display(a)-display(b)));
      if(!played.length)assert.equal(display(a),display(b));
      if(j===sessions.length-1)assert.equal(a.n,people[i].games);
      return {...a,i,raw:played.length?raw:null,name:a.name==='Vương'?'VươngND':a.name,points:display(a),start:b.r,prevRank:b.rank,
        prevPoints:display(b),delta:played.length?delta:null};
    });
    before=after;
    return {date:matches[0].date,ids:matches.map(m=>m.id),parts,board};
  });
}
const results={};
for(let pct=0;pct<=100;pct+=5)results[pct]=replay(pct/100);
const old=results[0],current=results[100];
const directResults={};
for(let pct=0;pct<=100;pct+=5)directResults[pct]=replay(pct/100,true);
const direct=directResults[100];
assert.equal(current.flatMap(s=>s.parts.flat()).length,40);
assert.deepEqual(old.at(-1).board.toSorted((a,b)=>a.rank-b.rank).map(x=>+x.points.toFixed(2)),[1013.47,1008.90,1008.04,1007.06,1006.11,1004.65,996.07,995.94,994.61,992.69,992.67,985.81]);
for(const [j,s] of current.entries()){
 console.table(s.board.toSorted((a,b)=>(a.rank??99)-(b.rank??99)).map(p=>[p.name,old[j].board[p.i].rank,p.rank,p.base,p.r.toFixed(3),p.points.toFixed(3),p.delta?.toFixed(3),(p.points-old[j].board[p.i].points).toFixed(3), (p.r-old[j].board[p.i].r).toFixed(3)]));
}
writeFileSync(file('ket-qua.json'),JSON.stringify({tiers,weights,values,old,current,direct},null,2));
const packet=JSON.stringify({tiers,weights,values,blend:results,direct:directResults}).replaceAll('<','\\u003c');
writeFileSync(file('preview.html'),readFileSync(file('mau.html'),'utf8').replace('/*DATA*/',()=>packet));
