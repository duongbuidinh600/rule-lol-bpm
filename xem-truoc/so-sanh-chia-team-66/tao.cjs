// Chạy từ thư mục gốc bằng node xem-truoc/so-sanh-chia-team-66/tao.cjs
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
global.window={};require(root+'/site-bxh-lol/dist/history-data.js');
const d=root+'/xem-truoc/rating-15-12/kiem-tra-can-bang/', {roster}=require(d+'roster.json'),{evaluate,band}=require(d+'model.cjs'),fs=require('fs');
const profiles=require(root+'/site-bxh-lol/dist/players.json');
const game=window.BPM_HISTORY.at(-1);
const list=game.standings.map(p=>{
 const member=profiles.members.find(m=>!m.archived&&(m.sourceName===p.name||m.accounts.includes(p.name)));
 return {...p,name:member.name}
})
const pts=list.filter(p=>p.rank&&!p.estimated).map(p=>({...roster.find(r=>r.name==(p.name==='Vương'?'VươngND':p.name)),rank:p.rank,score:p.score,account:p.id,games:p.games}))
const latest=pts.filter(p=>game.players.some(l=>l.id===p.account))
const score=a=>a.reduce((s,r)=>s+r.score,0), memo=new Map();
function est(a){let key=a.map(a=>a.rank).join(',');if(!memo.has(key))memo.set(key,evaluate(a));return memo.get(key)}
const all=[];for(let a of pts)for(let b of pts)if(a.rank<b.rank)all.push(pts.filter(x=>x!==a&&x!==b))
function test(t,picks){
 const blue=t.filter((p,i)=>picks.includes(i+1)),red=t.filter(p=>!blue.includes(p)),one=est(blue),two=est(red)
 const diff=one.avg-two.avg
 return {blue,red,one,two,diff,band:band(diff),sd:score(blue)-score(red)}
}
const A=[1,3,5,8,10],B=[1,4,6,7,9]
let testSet=all.map(t=>({miss:pts.filter(x=>!t.includes(x)).map(r=>r.name),t,a:test(t,A),b:test(t,B)}));

assertInput()
function assertInput(){
 if (game.id!=='VN2-1673146530'||pts.length!==12||latest.length!==10||new Set(pts.map(p=>p.id)).size!==12)throw Error('Kiểm tra lại dữ liệu đầu vào ngày 15/12.');
}
const assert=require('node:assert/strict');
const saved=new Map(),points={C:1,B:2,A:3,S:4};
function hist(team){
 const key=team.map(p=>p.rank).join('-');if(saved.has(key))return saved.get(key);
 const dist=Array(21).fill(0);
 function visit(free,lanes,score,weight) {
  if(!free.length){dist[score]+=weight;return}
  for(let p of free){
   const best=Math.max(...lanes.map(k=>points[p.grades[k]]));
   const choices=lanes.filter(k=>points[p.grades[k]]===best);
   for(let k of choices)visit(free.filter(q=>q!==p),lanes.filter(j=>j!==k),score+best,weight/(free.length*choices.length));
  }
 }
 visit(team,[0,1,2,3,4],0,1);
 assert(Math.abs(dist.reduce((a,w,i)=>a+i*w,0)-est(team).avg)<1e-8)
 saved.set(key,dist);return dist
}
function risk(row){
 const d=[0,0,0];
 hist(row.blue).forEach((w,i)=>{if(w)hist(row.red).forEach((v,j)=>d[band(i-j)]+=w*v)});
 assert(Math.abs(d.reduce((a,b)=>a+b,0)-1)<1e-8);
 return d;
}
for(let r of testSet)for(let side of ['a','b'])r[side].prob=risk(r[side]);
const extract=t=>({
 x:t.one.avg,y:t.two.avg,xb:score(t.blue),yb:score(t.red),xc:t.one.cover,yc:t.two.cover,
 risk:t.prob[2],close:t.prob[0],gap:Math.abs(t.diff),group:t.band
})
const result=testSet.map(({t,miss,a,b},i)=>{
 assert.equal(a.blue.filter(p=>b.red.includes(p)).length,4);
 assert.equal(b.blue.filter(p=>a.red.includes(p)).length,4);
 return {id:i+1,miss,latest:t.every(p=>latest.includes(p)),ten:t.map(p=>p.rank),a:extract(a),b:extract(b)};
});
assert.equal(result.length,66);
assert.equal(new Set(result.map(r=>r.miss.join(','))).size,66);
assert.equal(result.filter(r=>r.latest).length,1);
for(const [k,expected] of [['a',[28,30,8]],['b',[26,36,4]]])assert.deepEqual([0,1,2].map(i=>result.filter(t=>t[k].group===i).length),expected);
const dataset={A,B,people:pts.map(({name,rank,games,score,grades})=>({name,rank,games,score,grades})),rows:result}
const save=(f,s)=>fs.writeFileSync(path.join(__dirname,f),s)
const html=fs.readFileSync(path.join(__dirname,'mau.html'),'utf8').replace('@@DATA@@',()=>JSON.stringify(dataset))
save('preview.html',html)
const fmt=(v,d=4)=>v.toFixed(d).replace('.',',')
const hdr=['STT','Nghỉ 1','Nghỉ 2',...['A','B'].flatMap(k=>['Đội Xanh','Đội Đỏ','Sở trường Xanh','Sở trường Đỏ','Chênh sở trường','Đội nhỉnh hơn','Mức lệch','Tổng BXH Xanh','Tổng BXH Đỏ','Chênh BXH','% gần cân sau chọn lane','% lệch rõ sau chọn lane'].map(s=>k+' · '+s)),'Chênh sở trường nhỏ hơn']
const csv=[hdr,...result.map(r=>[r.id,...r.miss,...['a','b'].flatMap(k=>{
 const p=r[k],slots=k=='a'?A:B;
 const team=blue=>r.ten.filter((n,i)=>slots.includes(i+1)===blue).map(n=>pts[n-1].name).join(' / ');
 return [team(true),team(false),fmt(p.x),fmt(p.y),fmt(p.gap),p.x>p.y?'Xanh':'Đỏ',['Gần cân','Nghiêng nhẹ','Nghiêng rõ'][p.group],fmt(p.xb,2),fmt(p.yb,2),fmt(Math.abs(p.xb-p.yb),2),fmt(p.close*100,2),fmt(p.risk*100,2)];
}),r.a.gap<r.b.gap?'A':'B'])]
save('chi-tiet-66-nhom.csv','\ufeff'+csv.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n'))
console.log('Đã tạo',result.length,'nhóm. Nhóm 15/12',result.find(t=>t.latest))

