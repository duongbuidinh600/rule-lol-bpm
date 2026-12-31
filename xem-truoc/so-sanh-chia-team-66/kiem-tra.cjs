const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/preview.html','utf8').split('<script>')[1].split('</script>')[0];
const els={},ctx=vm.createContext({document:{getElementById:id=>els[id]??={scrollIntoView(){}},querySelectorAll:()=>[]}})
const run=s=>vm.runInContext(s,ctx)
run(src)
const count=()=>els.body.innerHTML.match(/<tr data-row/g)?.length||0;
assert.equal(count(),66);assert.match(els.title.textContent,/Hùng và Đạt/);assert.match(els.diag.innerHTML,/0,73/)
console.log(els.cards.innerHTML.replace(/<[^>]+>/g,' ').replace(/ +/g,' '),els.note.innerHTML)
for(const [view,n] of [['in',55],['out',11],['all',66]]){
 run('reset("'+view+'")');assert.equal(count(),n)
}
for(const [k,n] of [['a',37],['b',29],['both',10],['warn',12]]){
 els.mode.value=k;els.mode.onchange();assert.equal(count(),n)
}
els.reset.onclick()
for(const r of run('rows')){
 els.p1.value=r.miss[1];els.p2.value=r.miss[0];els.p2.onchange()
 assert.equal(count(),1);assert.equal(run('selected.id'),r.id)
 for(const row of [r.a,r.b]){
  assert.equal(row.group,row.gap<=1?0:row.gap<3?1:2)
  assert(Math.abs(row.gap-Math.abs(row.x-row.y))<1e-9);
  assert(row.risk>=0&&row.close>=0&&row.risk+row.close<=1.0000001)
 }
 for(const i of r.ten)assert.equal(els.lineups.innerHTML.split('>'+run('name('+i+')')+'</span>').length,3)
}
els.latest.onclick()
assert.equal(count(),66);assert.equal(run('selected.id'),64)
els.body.onclick({target:{closest:()=>({dataset:{row:4}})}});assert.equal(run('selected.id'),4)
console.log('OK, 66 groups, teams, filters, totals, 15/12')
