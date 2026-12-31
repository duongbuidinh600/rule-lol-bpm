const level={S:4,A:3,B:2,C:1};
const slots=[[1,4,6,7,10],[2,3,5,8,9]];
function split(roster,ids){
 const ten=roster.filter(p=>ids.includes(p.id)).sort((a,b)=>a.rank-b.rank||a.id-b.id);
 if (ten.length!==10 || ids.length!==10) throw Error('Hãy chọn đúng 10 người');
 return slots.map(seq=>seq.map(slot=>({...ten[slot-1],slot})));
}
function toggle(team,choices,id,col){
 if(!team.some(p=>p.id===id)||!Number.isInteger(col)||col<0||col>4)throw Error('Vị trí không hợp lệ');
 const next={...choices};
 if(next[id]===col)delete next[id];
 else if(!team.some(p=>next[p.id]===col))next[id]=col;
 return next;
}
function evaluate(team,choices={}){
 const picked=Array(5).fill(null),free=[];
 let base=0,good=0;
 for(const p of team){
  const j=choices[p.id];
  if(j==null){free.push(p);continue}
  if(!Number.isInteger(j)||j<0||j>4||picked[j])throw Error('Trùng hoặc sai vị trí');
  picked[j]=p;
  const v=level[p.grades[j]];
  base+=v;good+=+(v>=3);
 }
 const lanes=[0,1,2,3,4].filter(i=>!picked[i]);
 const cache=new Map();
 function calc(players,cols){
  if(!players.length)return {avg:0,min:0,max:0,cover:0};
  const key=players.map(p=>p.id).join(',')+'|'+cols.join('');
  if(cache.has(key))return cache.get(key);
  let avg=0,min=Infinity,max=0,cover=0;
  for(const [i,p] of players.entries()){
   const values=cols.map(c=>level[p.grades[c]]);
   const best=Math.max(...values),ties=values.filter(v=>v===best).length;
   for(const [k,v] of values.entries()){
    // Duyệt đủ các cách xếp khi xét biên. Chỉ các ưu tiên cao nhất tham gia trung bình.
    if(i>0&&v!==best)continue;
    const sub=calc(players.filter(x=>x!==p),cols.filter((_,z)=>z!==k));
    if(i===0){
     min=Math.min(min,v+sub.min);max=Math.max(max,v+sub.max);
     cover=Math.max(cover,+(v>=3)+sub.cover);
    }
    if(v===best)avg+=(v+sub.avg)/(players.length*ties);
   }
  }
  const r={avg,min,max,cover};cache.set(key,r);return r;
 }
 const t=calc(free,lanes);
 return {avg:t.avg+base,min:t.min+base,max:t.max+base,cover:t.cover+good,chosen:5-free.length,picked,
  rating:team.reduce((s,p)=>s+p.rating,0)/5,
  thin:lanes.map(c=>({c,able:free.filter(p=>level[p.grades[c]]>=2)})).filter(x=>x.able.length<=1)};
}
function band(diff){const d=Math.abs(diff);return d<=1+1e-9?0:d<3-1e-9?1:2}
function check(teams,choices={}){
 const sides=teams.map(t=>evaluate(t,choices));
 const [b,r]=sides,diff=b.avg-r.avg;
 const pairs=b.picked.map((p,k)=>{
  const q=r.picked[k],gap=p&&q?level[p.grades[k]]-level[q.grades[k]]:null;
  return {p,q,gap,alert:gap!=null&&Math.abs(gap)>=2};
 });
 return {sides,diff,band:band(diff),pairs,count:b.chosen+r.chosen};
}
if(typeof module!=='undefined')module.exports={level,slots,split,toggle,evaluate,band,check};
