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
const display = p => 1000+(p.r-1000)*p.n/(p.n+4);
const initial = people.map(({name})=>({name,r:1000,n:0,rank:null}));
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
function closeSession(before, matches, mode){
  const parts=matches.map(game=>scoreGame(before,game,mode));
  const after=before.map((p,i)=>{
    const xs=parts.flat().filter(x=>x.i===i);
    return {...p,r:p.r+sum(xs.map(x=>x.delta)),n:p.n+xs.length};
  });
  for(const p of after)if(p.n)p.rank=1+after.filter(q=>q.n&&display(q)>display(p)+1e-9).length;
  assert(Math.abs(sum(after.map(p=>p.r))-1000*people.length)<1e-7);
  return {parts,after};
}
const sessions=[...new Set(games.map(m=>m.date))].sort().map(d=>games.filter(m=>m.date===d));
const out={cut};
const variants={original:2.62,half:1.31,zero:0};
for(let pct=5;pct<100;pct+=5)if(pct!==50)variants[pct]=2.62*(1-pct/100);
for(const [mode,weight] of Object.entries(variants).sort((a,b)=>b[1]-a[1])){
  let before=initial;
  out[mode]=sessions.map(matches=>{
    const snapshot=before.map(p=>Object.freeze({...p}));
    const {parts,after}=closeSession(snapshot,matches,weight);
    assert.deepEqual(after,closeSession(snapshot,[...matches].reverse(),weight).after);
    parts.forEach(xs=>{
      assert(Math.abs(sum(xs.map(p=>p.delta)))<1e-8);
      for(const p of xs){
        assert(Math.abs(p.personal+p.win+p.duel+p.adjustment-p.delta)<1e-8);
        assert.equal(p.rank,before[p.i].rank);
        if(!p.rank||!p.other)assert.equal(p.duel,0);
      }
    });
    const board=after.map((a,i)=>{
      const delta=a.r-before[i].r;
      assert(Math.abs(delta-sum(parts.flat().filter(p=>p.i===i).map(p=>p.delta)))<1e-8);
      return {...a,i,name:a.name==='Vương'?'VươngND':a.name,points:display(a),start:before[i].r,
        delta:a.n>before[i].n?delta:null};
    });
    before=after;
    return {date:matches[0].date,ids:matches.map(x=>x.id),parts,board};
  });
  assert.equal(out[mode].flatMap(s=>s.parts.flat()).length,40);
  console.log(mode,weight);
  for (const p of out[mode][1].board.toSorted((a,b)=>a.rank-b.rank)){
    const a=out.original[1].board[p.i];
    console.log(p.rank,p.name,p.points.toFixed(4),(p.points-a.points).toFixed(2),out[mode][0].board[p.i].delta?.toFixed(2),p.delta?.toFixed(2));
  }
}
assert.deepEqual(out.original[1].board.toSorted((a,b)=>a.rank-b.rank).map(p=>+p.points.toFixed(2)),
[1012.98,1009.77,1009.12,1008.31,1005.16,1004.29,997.54,995.89,994.61,992.68,991.57,984.34]);
const report={};
for(const [mode,weight] of Object.entries(variants)){
  const pct=Math.round(100*(1-weight/2.62));
  report[pct]=out[mode];
  for(const [j,s] of out[mode].entries()){
    for(const [k,ps] of s.parts.entries()){
      const {kills}=sessions[j][k];
      ps.forEach((p,l)=>{
        const prev=out.original[j].parts[k][l];
        const lead=(kills[0]-kills[1])/(sum(kills)+10);
        const expected=['Mid','Top','ADC'].includes(p.role)?prev.perf-(pct/100)*2.62*lead*(l<5?1:-1):prev.perf;
        assert(Math.abs(p.perf-expected)<1e-8);
        if(j===0)assert.equal(p.duel,0);
      });
    }
  }
}
assert.equal(Object.keys(report).length,21);
writeFileSync(file('ket-qua.json'),JSON.stringify({original:report[0],half:report[50],zero:report[100]},null,2));
const data=JSON.stringify({report,kills:games.map(g=>g.kills)}).replaceAll('<','\\u003c');
writeFileSync(file('preview.html'),readFileSync(file('mau.html'),'utf8').replace('/*DATA*/',()=>data));
