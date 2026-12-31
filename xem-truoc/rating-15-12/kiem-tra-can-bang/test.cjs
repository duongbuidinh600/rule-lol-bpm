const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {split,check,evaluate,toggle,band,level}=require('./model.cjs');
const {roster,initial}=require('./roster.json');
const teams=split(roster,initial),ids=teams.flat().map(p=>p.id);
assert.deepEqual(teams.map(t=>t.map(p=>p.name)),[['HAShinichi','Hải','Sỹ Huy','VươngND','MinhNC'],['Sơn','Dương','Lâm','DũngPV','Huy Hưng']]);
assert.deepEqual([0,1,-1.5,2.99,-3,5].map(band),[0,0,1,1,2,2]);
const perms=a=>!a.length?[[]]:a.flatMap(x=>perms(a.filter(y=>y!==x)).map(q=>[x,...q]));
const orders=perms([0,1,2,3,4]);
const ways=team=>orders.map(o=>o.map((j,i)=>level[team[i].grades[j]]));
let n=0;
for(let a=0;a<12;a++)for(let b=0;b<a;b++){
 const pool=roster.filter((p,i)=>i!==a&&i!==b).map(p=>p.id);
 const t=split(roster,pool.slice().reverse());
 assert.deepEqual(t.map(row=>row.map(p=>pool.indexOf(p.id)+1)),[[1,4,6,7,10],[2,3,5,8,9]]);
 for(const side of t){
  const all=ways(side),sums=all.map(v=>v.reduce((x,y)=>x+y)),e=evaluate(side);
  assert.equal(e.min,Math.min(...sums));assert.equal(e.max,Math.max(...sums));
  assert.equal(e.cover,Math.max(...all.map(v=>v.filter(x=>x>=3).length)));
  assert(e.avg>=e.min-1e-9&&e.avg<=e.max+1e-9);
 }
 n++;
}
assert.equal(n,66);
assert.deepEqual(check(teams).sides.map(t=>t.avg.toFixed(5)),['12.06565','15.19356']);
let tie,possible=0;
for(const x of orders)for(const y of orders){
 const c=Object.fromEntries(ids.map((id,i)=>[id,[...x,...y][i]]));
 const report=check(teams,c);
 const scores=teams.map(t=>t.map(p=>level[p.grades[c[p.id]]]).reduce((a,b)=>a+b));
 assert.equal(report.diff,scores[0]-scores[1]);assert.equal(report.count,10);
 assert(report.pairs.every((v,k)=>v.p&&v.q&&c[v.p.id]===k&&c[v.q.id]===k&&v.alert===(Math.abs(v.gap)>=2)));
 if(!report.diff&&report.pairs.some(v=>v.alert))tie=c;
 possible++;
}
assert(tie);assert.equal(possible,14400);
const page=fs.readFileSync(__dirname+'/preview.html','utf8'),nodes={};
assert(!/@@|https?:\/\//.test(page));
const get=id=>nodes[id]??={focus(){},showModal(){this.open=true},close(){this.open=false},querySelectorAll(){return []}};
const ctx=vm.createContext({document:{getElementById:get}}),run=s=>vm.runInContext(s,ctx);
run(page.split('<script>')[1].split('</script>')[0]);
const click=(id,col)=>nodes.teams.onclick({target:{closest:()=>({id:'pick-'+id+'-'+col,dataset:{id,col,side:+(ids.indexOf(id)>=5)}})}});
assert.match(nodes.summary.innerHTML,/3,13/);
assert.equal(nodes.teams.innerHTML.match(/aria-pressed="false"/g).length,50);
click(0,0);click(1,0);assert.equal(run('Object.keys(choices).length'),1);
click(0,2);assert.equal(run('choices[0]'),2);click(0,2);assert.equal(run('Object.keys(choices).length'),0);
for(const [i,id] of ids.entries()){
 click(id,tie[id]);assert.equal(run('Object.keys(choices).length'),i+1);
}
assert.match(nodes.summary.innerHTML,/gần cân/);assert.match(nodes.summary.innerHTML,/kèo lệch/);
assert.equal(run('JSON.stringify(teams)'),JSON.stringify(teams));
nodes.reset.onclick();assert.match(nodes.summary.innerHTML,/0\/10/);
nodes.change.onclick();nodes.list.onchange({target:{value:'0',checked:false}});assert(nodes.apply.disabled);
nodes.list.onchange({target:{value:'10',checked:true}});nodes.apply.onclick();assert(run('ids.includes(10)&&!ids.includes(0)'));
nodes.change.onclick();nodes.default.onclick();nodes.apply.onclick();assert.match(nodes.summary.innerHTML,/3,13/);
console.log('OK',n,'rosters,',possible,'lane combinations, team lock, conflict, tie warning, reset and roster controls.');
