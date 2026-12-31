// BPM LoL | Bản thử ngoại tuyến. Chạy bằng Node.js 22+ với lệnh node rating.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {matchup} from './doi-dau-cu.mjs';
const file=name=>new URL(name,import.meta.url);
const data=JSON.parse(readFileSync(file('du-lieu.json'),'utf8'));
const {people,games}=data;
const names=people.map(p=>p.name), grades=['D','C','B','A','A+','S','S+'];
const range=n=>Array.from({length:n},(_,i)=>i), all=range(12);
const sum=a=>a.reduce((x,y)=>x+y,0), avg=a=>sum(a)/a.length;
const clamp=x=>Math.min(1,Math.max(-1,x)), round=x=>Math.sign(x)*Math.round(100*Math.abs(x)+1e-9)/100;
const ranks=a=>a.map((x,i)=>x==null?null:1+a.filter(y=>y!=null&&y>x+1e-9).length);
const init=rating=>all.map(i=>({score:rating?1000:0,n:0,rank:null}));
function update(s,ids,changes){
 assert(changes.every(Number.isFinite));
 ids.forEach((i,k)=>{s[i].n++;s[i].score+=changes[k]});
 const r=ranks(s.map(p=>p.n?p.score:null));
 s.forEach((p,i)=>p.rank=r[i]);
}
const variant=process.argv[2] || 'team';
assert(['base','team'].includes(variant));
const kfactor=({n})=>variant==='base' ? (n<4?30:n<10?24:n<20?20:18) : Math.max(10,Math.min(30,120/(n+1)));
function rate(s,ids,g,win,details=false){
 const r=ids.map(i=>s[i].score);
 const rT=[avg(r.slice(0,5)),avg(r.slice(5))],gT=[avg(g.slice(0,5)),avg(g.slice(5))];
 const r10=avg(rT),g10=avg(gT);
 const chance=1/(1+10**((rT[1]-rT[0])/200));
 const parts=[];
 const raw=ids.map((i,k)=>{
  const t=+(k>=5),o=(k+5)%10,a=s[i],b=s[ids[o]],K=kfactor(a);
  // Phân hạng so với cả trận và đội. Sau 4 trận, bản team dùng đồng đội làm mốc.
  const wt=(variant==='team'&&a.n>=4)?1:.25;
  const pg=gT[t]*wt+g10*(1-wt),pr=rT[t]*wt+r10*(1-wt);
  const P=clamp((g[k]-pg-(r[k]-pr)/50)/3);
  let D=0;
  if(a.n&&b.n){
   D=clamp((g[k]-g[o]-(r[k]-r[o])/50)/3);
   if(b.rank-a.rank>=5)D=Math.min(0,D);
   if(a.rank-b.rank>=5)D=Math.max(0,D);
  }
  const W=2*(Number(win)-chance)*(t?-1:1);
  if(details)parts.push({K,P:.60*K*P,D:.25*K*D,W:.15*K*W,pre:a.score,rank:a.rank,foe:ids[o]});
  const signal=.6*P+.25*D+.15*W;
  return K*signal;
 });
 const correction=avg(raw),changes=raw.map(x=>x-correction);
 if(details)assert(Math.abs(sum(changes))<1e-8);
 update(s,ids,changes);
 if(details)return parts.map((p,k)=>({...p,correction:-correction,delta:changes[k],after:s[ids[k]].score}));
}
function original(s,ids,g,win){
 const changes=ids.map((i,k)=>{
  const a=s[i],o=(k+5)%10,b=s[ids[o]];
  const base=(a.rank&&a.rank<=3?[-2,-1.25,0,.8,1.2,1.6,1.85]:a.rank>=8&&a.rank<=10?[-1.5,-.75,0,1.1,1.5,1.85,2.10]:[-1.5,-.75,0,.8,1.2,1.6,1.85])[g[k]];
  assert(Number.isFinite(base));
  const x=base+((k<5)===win ? .25 : -.25)+matchup(a.n?a:null,b.n?b:null,grades[g[k]],grades[g[o]]);
  return round(2.5*clamp(x*(x>0?[1.05,1,1.05,1.05,.90][k%5]:1)/2.5));
 });
 update(s,ids,changes);
 return changes;
}
const old=init(false),newR=init(true);
const logs=games.map((m,j)=>{
 const ids=m.players.map(p=>p.i),g=m.players.map(p=>grades.indexOf(p.grade));
 assert.equal(new Set(ids).size,10);
 const d=m.players.map(p=>p.delta);
 if(j<2)update(old,ids,d);else assert.deepEqual(original(old,ids,g,m.win),d);
 const parts=rate(newR,ids,g,m.win,true);
 return {...m,players:m.players.map((p,k)=>({...p,oldDelta:p.delta,...parts[k]}))};
});
people.forEach((p,i)=>{assert.equal(p.rank,old[i].rank);assert.equal(p.score,round(old[i].score));assert.equal(p.games,newR[i].n)});
const real=people.map((p,i)=>({...p,i,rating:newR[i].score,newRank:newR[i].rank,trail:logs.map(m=>m.players.find(a=>a.i===i)?.delta??null)})).sort((a,b)=>a.newRank-b.newRank);
console.table(real.map(p=>[p.name,p.rank,p.newRank,...p.trail.map(t=>t==null?null:round(t)),round(p.rating)]));

// Independent latent scores, never read by either ranking model.
function rng(seed){
  let a=seed|0;
  return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);
    t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
}
function cdf(x){
  const t=1/(1+.2316419*Math.abs(x));
  const z=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t))));
  return x===0 ? .5 : x<0?z:1-z;
}
const nRuns=Number(process.argv[3]||2000), days=30,seed=Number(process.argv[4]||16122026);
const sequence=[0,3,5,6,9,1,2,4,7,8];
const randomSeed=all.map(i=>(i-5.5)*.25);
const pairs=(pool,s)=>{
 const sorted=[...pool].sort((a,b)=>s[a].rank-s[b].rank || a-b);
 return sequence.map(k=>sorted[k]);
};
const teamDiff=(ids,val)=>sum(ids.slice(0,5).map((i,j)=>val[i]-val[ids[5+j]]));
const quant=(a,q)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*q)];
const methods=['old','rating','random'];
const experiments={};
function sim(type){
 const noise=type==='noise'?2.1:1.2;
 const err=Math.sqrt(10*noise**2+3.5**2);
 const target=type==='rise',twins=type==='rare'||type==='mid';
 const curves=Array.from({length:days},()=>methods.map(()=>({fair:0,edge:0,mae:0,top4:0,rank:0,rare:0,regular:0})));
 const perRun=methods.map(()=>[]), streaks=[[],[]], gaps=[[],[]];
 for(let r=0;r<nRuns;r++){
  const roll=rng(seed+r*11+['stable','noise','rare','rise','equal','mid','anchor','neutral'].indexOf(type)*100000);
  const norm=()=>Math.sqrt(-2*Math.log(1-roll()))*Math.cos(2*Math.PI*roll());
  function shuffle(arr){
   const a=[...arr];
   for(let i=a.length-1;i>0;i--){const j=Math.floor(roll()*(i+1));[a[j],a[i]]=[a[i],a[j]]}
   return a;
  }
  const s=[old.map(x=>({...x})),newR.map(x=>({...x}))];
  const ix=shuffle(all), skills=Array(12).fill(0);
  ix.forEach((i,j)=>skills[i]=randomSeed[j]);
  const low=ix[0],rare=ix[type==="mid"?5:9],regular=ix[type==="mid"?6:10];
  if(twins)skills[rare]=skills[regular]=type==="mid"?0:1;
  if(type==="anchor") {
    const observed=all.map(i=>avg(logs.flatMap(m=>m.players.filter(p=>p.i===i).map(p=>grades.indexOf(p.grade)))));
    const noisy=observed.map(v=>v+norm()*.85);
    const ranked=ranks(noisy);
    for(const i of all)skills[i]=randomSeed[12-ranked[i]];
  }
  if(type==='equal')skills.fill(0);
  const rares=new Set(shuffle(range(days)).slice(0,6));
  const regs=new Set(shuffle(range(days)).slice(0,26));
  const season=[0,0,0],streak=[0,0],first=[0,0];
  for(let d=0;d<days;d++){
   if(target&&d===10)skills[low]=1;
   const truth=ranks(skills);
   const priority=shuffle(all);
   const pool=twins?[...(rares.has(d)?[rare]:[]),...(regs.has(d)?[regular]:[]),...priority.filter(i=>i!==regular&&i!==rare)].slice(0,10)
    :target?[low,...priority.filter(i=>i!==low)].slice(0,10):priority.slice(0,10);
   const lane=all.map(roll);
   const gamesSim=[0,1].map(()=>({form:skills.map(x=>x+norm()*noise),extra:3.5*norm(),misc:all.map(()=>norm()*.55)}));
   for(let h=0;h<3;h++){
    const ids=h===2?shuffle(pool):pairs(pool,s[h]);
    const p=cdf(teamDiff(ids,skills)/err);
    const metric=curves[d][h], good=+(p>=.4&&p<=.6);
    metric.fair+=good;metric.edge+=Math.abs(p-.5);season[h]+=good;
    if(h===2)continue;
    // Same 5v5 lineup both games. Position only serves to pair opponents for scoring.
    const A=ids.slice(0,5).sort((i,j)=>lane[i]-lane[j]),B=ids.slice(5).sort((i,j)=>lane[i]-lane[j]);
    for(let m=0;m<2;m++){
      const {form,extra,misc}=gamesSim[m],ten=m?[...B,...A]:[...A,...B];
      const w=teamDiff(ten,form)+extra>0;
      const gradesIndex=ten.map((id,k)=>Math.min(6,Math.max(0,Math.round(2.72+.78*form[id]+(type==='neutral'?0:((k<5)===w) ? .85 : -.85)+misc[id]))));
      (h?rate:original)(s[h],ten,gradesIndex,w);
    }
    metric.mae+=avg(all.map(i=>Math.abs(s[h][i].rank-truth[i])));
    metric.top4+=+(s[h][low].rank<=4);
    metric.rank+=s[h][low].rank;
    metric.rare+=s[h][rare].rank;metric.regular+=s[h][regular].rank;
    if(target&&d>=10){
     streak[h]=s[h][low].rank<=4?streak[h]+1:0;
     if(!first[h]&&streak[h]===3)first[h]=d-9;
    }
    if(d===days-1&&twins)gaps[h].push(s[h][rare].rank-s[h][regular].rank);
   }
  }
  season.forEach((f,j)=>perRun[j].push(f/days));
  for(let h=0;h<2;h++)streaks[h].push(first[h]||21);
  assert(Math.abs(sum(s[1].map(p=>p.score))-12000)<1e-6);
 }
 curves.forEach(row=>row.forEach(obj=>Object.keys(obj).forEach(key=>obj[key]/=nRuns)));
 const diff=perRun[1].map((v,i)=>v-perRun[0][i]);
 const mean=avg(diff);
 const summaries=perRun.map((arr,j)=>({fair:avg(arr),last:avg(curves.slice(-10).map(day=>day[j].fair)),edge:avg(curves.map(day=>day[j].edge)),mae:curves.at(-1)[j].mae}));
 const paired={mean,ci:1.96*Math.sqrt(sum(diff.map(x=>(x-mean)**2))/(nRuns-1)/nRuns),better:avg(diff.map(v=>+(v>0))),same:avg(diff.map(v=>+(v===0)))};
 const result={curves,summaries,paired};
 if(target)result.recovery=streaks.map(a=>({median:quant(a,.5),never:avg(a.map(x=>+(x===21))),by5:avg(a.map(x=>+(x<=5)))}));
 if(twins)result.gap=gaps.map(a=>({mean:avg(a),abs:avg(a.map(Math.abs))}));
 if(type==='equal')result.summaries.forEach(x=>{delete x.mae});
 experiments[type]=result;
 console.log(type,summaries.map(o=>[o.fair,o.last,o.mae,o.edge].map(v=>v?.toFixed(4))),paired,result.gap??result.recovery??'');
 if(twins||target)console.log(curves.at(-1).slice(0,2));
}
for(const type of ['stable','noise','rare','rise','equal','mid','anchor','neutral'])sim(type);
writeFileSync(file('ket-qua-'+variant+'.json'),JSON.stringify({real,logs,experiments,nRuns,days,seed}));
