// BPM LoL. Dùng Node 22+. Mọi tệp xuất chỉ nằm cạnh mã mô phỏng.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const file=n=>new URL(n,import.meta.url);
const input=JSON.parse(readFileSync(file('dau-vao.json'),'utf8'));
const methods=['old','current','direct','frozen','random'];
const scenarios=['main','exact','offrole','uncertain','shuffle','rare','rise','regulars'];
const N=+(process.argv[2]||2000), SEED=15122026, days=30;
const range=n=>Array.from({length:n},(_,i)=>i), ids=range(12), dayIds=range(days);
const sum=a=>a.reduce((t,x)=>t+x,0),mean=a=>sum(a)/a.length;

const sequence=[0,3,5,6,9,1,2,4,7,8];
const roles=input.tiers.roles, names=input.direct[1].board.map(p=>p.name);
const pref=names.map(n=>input.tiers.members[n].map(g=>({S:1.5,A:.5,B:-.5,C:-1.5})[g]));
const initial=method=>input[method][1].board.map(p=>({r:p.r,n:p.n,rank:p.rank,points:p.points,base:p.base,direct:p.direct}));
const clamp=x=>Math.max(-1,Math.min(1,x));
function rng(seed){
 let a=seed|0;
 const uniform=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 const normal=()=>Math.sqrt(-2*Math.log(1-uniform()))*Math.cos(2*Math.PI*uniform());
 const shuffle=array=>{const b=array.slice(); for(let k=b.length-1;k>0;k--){let j=Math.floor(uniform()*(k+1));[b[k],b[j]]=[b[j],b[k]]}return b;};
 return {uniform,normal,shuffle};
}
const desc=(a,b)=>b-a;
const rank=values=>values.map(v=>1+values.reduce((k,x)=>k+Number(x>v+1e-9),0));
// Thứ tự chọn lane ngẫu nhiên, chọn sở trường còn trống. Không đổi thành viên hai đội.
function seats(team,order){
 const result=Array(5).fill(-1);
 for(const i of team){
   const row=order[i];
   let best=-1,score=-Infinity;
   for(let r=0;r<5;r++)if(result[r]<0&&row[r]>score){score=row[r];best=r;}
   result[best]=i;
 }
 return result;
}
function roleOrder(roll,profiles,random){
 return profiles.map(row=>row.map(v=>(random?0:v)+roll()*.9));
}
// Hệ quy chiếu riêng, không dùng Rating để tính năng lực. Tần suất vai trò trong nhóm 5 ngẫu nhiên.
function roleFreq(){
 const {uniform,shuffle}=rng(20261201);
 const count=ids.map(()=>[0,0,0,0,0]);
 for(let i=0;i<250000;i++){
    const team=shuffle(ids),order=roleOrder(uniform,pref,false);
    for(let start of [0,5])seats(team.slice(start,start+5),order).forEach((p,j)=>count[p][j]++);
 }
 return count.map(row=>row.map(n=>n/sum(row)));
}
const freq=roleFreq();
const cuts=[[0,2.6,4.1,5.6,6.3,6.8,7.9,10],[0,39.3,53.5,64.6,66.8,69.6,71.7,100],[0,46.8,52.8,60.5,63.7,66.6,68.5,100]];
const limits=[cuts[0],cuts[1],cuts[0],cuts[0],cuts[2]];
const factor=[1.05,1.05,1.05,1,.75];
function performance(form,eps,k,lead){
 const neutral=Math.min(6.9999,Math.max(0,3.25+.90*form+eps));
 const band=Math.floor(neutral),line=limits[k],raw=line[band]+(neutral-band)*(line[band+1]-line[band]);
 const v=Math.max(0,Math.min(line[7],raw+(line===cuts[0]?1.31*lead:0)));
 let j=0;while(j<6&&v>=line[j+1])j++;
 return j+(v-line[j])/(line[j+1]-line[j]);
}
function score(state,ten,g,win){
 const rt=[0,0],gt=[0,0];
 for(let k=0;k<10;k++){const t=+(k>=5);rt[t]+=state[ten[k]].r/5;gt[t]+=g[k]/5;}
 const chance=1/(1+10**((rt[1]-rt[0])/200));
 const raw=g.map((v,k)=>{
  const t=+(k>=5),o=(k+5)%10,p=state[ten[k]],q=state[ten[o]];
  const w=p.n<4?.25:1;
  const G=w*gt[t]+(1-w)*(gt[0]+gt[1])/2,R=w*rt[t]+(1-w)*(rt[0]+rt[1])/2;
  const P=clamp((v-G-(p.r-R)/50)/3);
  let D=0;
  if(p.rank&&q.rank){
    D=clamp((v-g[o]-(p.r-q.r)/50)/3);
    if(q.rank-p.rank>=5)D=Math.min(0,D);
    if(p.rank-q.rank>=5)D=Math.max(0,D);
    if(k%5===4){
      const own=state[ten[k-1]].rank,foe=state[ten[o-1]].rank;
      if(own&&foe&&Math.abs(foe-own)>=5&&D*(foe-own)>0)D*=.5;
    }
  }
  const W=2*(Number(win)-chance)*(t?-1:1);
  const K=Math.max(10,Math.min(30,120/(p.n+1)))*factor[k%5];
  return K*(.60*P+.25*D+.15*W);
 });
 const fix=mean(raw);
 return raw.map(v=>v-fix);
}
// Hai trận dùng đúng cùng mốc. Mảng pts đánh chỉ số theo thành viên.
function close(state,ten,pts){
 for(const i of ten){
  const p=state[i];p.n+=2;
  p.r+=pts[i]*(p.direct?p.n/(p.n+4):1);
  p.points=p.direct?p.r:(4*p.base+p.n*p.r)/(p.n+4);
 }
 const ranks=rank(state.map(p=>p.n?p.points:-1e6));
 state.forEach((p,k)=>p.rank=p.n?ranks[k]:null);
}
function checkActual(){
 for (const method of methods.slice(0,3)){
  const sessions=input[method];
  const state=sessions[1].board.map(p=>({r:p.direct?p.base:1000,n:0,rank:null,points:p.base,base:p.base,direct:p.direct}));
  for(const day of sessions){
   const pts=ids.map(()=>0);
   for(const match of day.parts){
    const ten=match.map(x=>x.i);
    const changes=score(state,ten,match.map(x=>x.g),match[0].win>0);
    match.forEach((x,k)=>{assert.equal(x.role,roles[k%5]);assert(Math.abs(x.delta-changes[k])<1e-8);pts[x.i]+=changes[k]});
   }
   close(state,day.parts[0].map(x=>x.i),pts);
   for(const q of day.board){
    const a=state[q.i];assert(Math.abs(q.points-a.points)<1e-8);assert.equal(q.n,a.n);
    assert.equal(a.rank,q.rank);
   }

  }
 }
}
checkActual();
function phi(x){
 const t=1/(1+.2316419*Math.abs(x));
 const a=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+1.330274429*t))));
 return x===0?.5:x<0?a:1-a;
}
const quant=(xs,p)=>xs.slice().sort(desc).reverse()[Math.floor((xs.length-1)*p)];
const summary=a=>({avg:mean(a),median:quant(a,.5),lo:quant(a,.1),hi:quant(a,.9)});
const paired=a=>{let m=mean(a);return {mean:m,ci:1.96*Math.sqrt(sum(a.map(x=>(x-m)**2))/(N-1)/N),positive:mean(a.map(v=>+(v>1e-9))),tie:mean(a.map(v=>+(Math.abs(v)<=1e-9)))};};
const SD=1.15,TEAM=3.5,err=Math.sqrt(10*SD*SD+TEAM*TEAM);
const slotDiff=x=>{let s=0;for(let i=0;i<5;i++)s+=x[i]-x[i+5];return s};
const pairedMethods=[0,1,3,4];
function simulate(sc){
 const curves=dayIds.map(()=>methods.map(()=>({fair:0,edge:0,mae:0,top:0,sweep:0,op:0,ref:0,roleGap:0,misled:0})));
 const per=methods.map(()=>[]),finalErr=methods.map(()=>[]);
 const players=ids.map(()=>({truth:[],rank:[],points:[],n:[],top:0}));
 const rstats=methods.map(()=>[]),series=dayIds.map(()=>ids.map(()=>0));
 const off=sc==='offrole',rare=sc==='rare',rise=sc==='rise';
 
 let example=[];
 for(let run=0;run<N;run++){
   const {uniform,normal,shuffle}=rng(SEED+run*17);
   const ix=shuffle(ids);
   const map=sc==='shuffle'?ix:ids;
   const prefs=map.map(i=>pref[i]);
   const sigma=sc==='exact'?0:sc==='uncertain'?.9:.45;
   const powers=prefs.map(row=>{
     const error=normal()*sigma;
     return row.map(v=>v+error+normal()*(sc==='exact'?0:sc==='uncertain'?.7:.35));
   });
   const effective=()=>powers.map((row,i)=>sum(row.map((v,k)=>v*(off?.2:freq[map[i]][k]))));
   let eff=effective(),truth=rank(eff);
   const focus=rise?truth.indexOf(12):ix[0];
   const plays=new Set(shuffle(dayIds).slice(0,6));
   const states=methods.slice(0,4).map(m=>initial(m==='frozen'?'direct':m));
   const season=methods.map(()=>0);
   for(const d of dayIds){
    if(rise&&d===10){powers[focus]=powers[focus].map(v=>v+2);eff=effective();truth=rank(eff);}
    const eligible=shuffle(ids);
    const pool=sc==='regulars'?input.direct[1].parts[0].map(p=>p.i):rare||rise?[...(rise||plays.has(d)?[focus]:[]),...eligible.filter(i=>i!==focus)].slice(0,10):eligible.slice(0,10);
    const randomTeam=shuffle(pool);
    const priority=ids.map(uniform),order=roleOrder(uniform,prefs,off);
    const forms=[0,1].map(()=>({z:ids.map(()=>SD*normal()),eps:ids.map(()=>.55*normal()),extra:TEAM*normal()}));
    for(let h=0;h<methods.length;h++){
      const state=states[h];
      const sorted=h===4?null:pool.slice().sort((i,j)=>state[i].rank-state[j].rank||i-j);
      const teams=h===4?randomTeam:sequence.map(k=>sorted[k]);
      const side=a=>seats(a.sort((i,j)=>priority[i]-priority[j]),order);
      const ten=[...side(teams.slice(0,5)),...side(teams.slice(5))];
      const independent=ten.map((i,k)=>powers[i][k%5]);
      const chance=phi(slotDiff(independent)/err),balanced=+(chance>=.4&&chance<=.6);
      const c=curves[d][h];
      const hypothetical=phi(slotDiff(ten.map(i=>eff[i]))/err);
      c.ref+=+(hypothetical>=.4&&hypothetical<=.6);
      c.roleGap+=Math.abs(chance-hypothetical);
      c.misled+=+(hypothetical>=.4&&hypothetical<=.6&&!balanced);
      season[h]+=balanced;c.fair+=balanced;c.edge+=Math.abs(chance-.5);c.sweep+=chance**2+(1-chance)**2;c.op+=+(chance<.3||chance>.7);
      if(h===4)continue;
      if(h!==3){
        const pts=ids.map(()=>0);
        const start=run===0?state.map(p=>p.points):null;
        const rounds=[];
        for(const [j,{z,eps,extra}] of forms.entries()){
          const v=ten.map((i,k)=>independent[k]+z[i]);
          const margin=slotDiff(v)+extra;
          const lead=Math.tanh(margin/18);
          const g=ten.map((i,k)=>performance(v[k],eps[i],k%5,k<5?lead:-lead));
          // Trận hai đổi bên, giữ nguyên năm thành viên mỗi đội.
          const orderTen=j?[...ten.slice(5),...ten.slice(0,5)]:ten;
          const orderG=j?[...g.slice(5),...g.slice(0,5)]:g;
          const delta=score(state,orderTen,orderG,j?margin<0:margin>0);
          orderTen.forEach((i,k)=>pts[i]+=delta[k]);
          if(run===0){
            assert(Math.abs(sum(delta))<1e-8);
            const ref=score(state,ten,g,margin>0);
            ten.forEach((i,k)=>assert(Math.abs(ref[k]-delta[orderTen.indexOf(i)])<1e-8));
            rounds.push({win:margin>0,delta:ref});
          }
        }
        close(state,ten,pts);
        if(run===0){
          assert.equal(new Set(ten).size,10);
          for(const i of ids){
            if(!ten.includes(i))assert.equal(start[i],state[i].points);
            else if(h===2)assert(Math.abs((state[i].points-start[i])-pts[i]*state[i].n/(state[i].n+4))<1e-8);
          }
          if(h===2&&sc==='main')example.push({day:d+1,ten,rounds,chance,start,points:state.map(p=>p.points),ranks:state.map(p=>p.rank)});
        }
      }
      const mae=mean(ids.map(i=>Math.abs(state[i].rank-truth[i])));
      const top=ids.filter(i=>state[i].rank<=4&&truth[i]<=4).length;
      c.mae+=mae;c.top+=top;
      
      if(d===days-1){
        finalErr[h].push(mae);
        if(rare||rise)rstats[h].push({err:Math.abs(state[focus].rank-truth[focus]),bias:state[focus].rank-truth[focus]});
      }
      if(h===2){
        for(const i of ids){
          series[d][i]+=state[i].rank/N;
          if(d===days-1){
            const a=players[i];a.truth.push(truth[i]);a.rank.push(state[i].rank);a.points.push(state[i].points);a.n.push((state[i].n-input.direct[1].board[i].n)/2);a.top+=+(state[i].rank<=4);
          }
        }
      }
    }
   }
   season.forEach((x,h)=>per[h].push(x/days));
 }
 for(const row of curves)for(const c of row)for(const key in c)c[key]/=N;
 const result=methods.map((key,h)=>{
   const avgMetric=(name,start=0,end=30)=>mean(curves.slice(start,end).map(day=>day[h][name]));
   const focus=rstats[h].length?{absolute:mean(rstats[h].map(v=>v.err)),bias:mean(rstats[h].map(v=>v.bias))}:null;
   return {key,fair:mean(per[h]),edge:avgMetric('edge'),last:avgMetric('fair',20),first:avgMetric('fair',0,10),ref:avgMetric('ref'),misled:avgMetric('misled')/avgMetric('ref'),roleGap:avgMetric('roleGap'),op:avgMetric('op'),sweep:avgMetric('sweep'),mae:h===4?null:mean(finalErr[h]),top:h===4?null:curves.at(-1)[h].top,focus};
 });
 assert(Math.abs(mean(players.map(p=>mean(p.n)))-25)<1e-7);
 assert(Math.abs(mean(players.map(p=>mean(p.rank)))-6.5)<1e-7);
 const comparisons=pairedMethods.map(h=>({name:methods[h],fair:paired(per[2].map((v,i)=>v-per[h][i])),mae:h===4?null:paired(finalErr[2].map((v,i)=>v-finalErr[h][i]))}));
 const playerData=players.map((p,i)=>({name:names[i],start:input.direct[1].board[i].rank,startPoints:input.direct[1].board[i].points,truth:mean(p.truth),place:summary(p.rank),rating:summary(p.points),count:mean(p.n),top:p.top/N}));
 return {curves,result,comparisons,players:playerData,series,example};
}
const out={N,SEED,days,roles,names,freq,scenarios:{}};
for(const s of scenarios){
 const r=simulate(s);out.scenarios[s]=r;
 console.log(s,r.result.map(x=>[x.key,(x.fair*100).toFixed(1),x.mae?.toFixed(2)]),r.comparisons[0].fair.mean);
}
writeFileSync(file('ket-qua.json'),JSON.stringify(out));
