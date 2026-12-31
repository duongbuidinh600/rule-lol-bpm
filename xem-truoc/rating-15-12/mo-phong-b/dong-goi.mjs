import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const file=n=>new URL(n,import.meta.url);
const q=JSON.parse(readFileSync(file('ket-qua.json'),'utf8'));
const boxes={};
const env={document:{getElementById:id=>boxes[id]??={}}};
assert.equal(q.N,2000);assert.equal(q.scenarios.main.example.length,30);
const page=readFileSync(file('mau.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify(q).replaceAll('<','\\u003c'));
const script=page.split('<script>')[1].split('</script>')[0];
vm.runInNewContext(script,env);
for (const [id,s] of Object.entries(q.scenarios)){
  env.render(id);
  assert.equal((boxes.players.innerHTML.match(/<tr>/g)||[]).length,13);
  assert.equal((boxes.balance.innerHTML.match(/<tr>/g)||[]).length,6);
  assert(s.curves.every(a=>a.every(c=>c.fair>=0&&c.fair<=0.8)));
  for(let i=0;i<12;i++)env.userView(id,i);
  assert(!/NaN|undefined/.test(JSON.stringify(boxes)));
}
for(let i=1;i<=30;i++){
 env.example(i);
 assert.equal((boxes.fixture.innerHTML.match(/<tr>/g)||[]).length,11);
 assert(!/NaN|undefined/.test(boxes.fixture.innerHTML));
 const d=q.scenarios.main.example[i-1];
 if(i>1)assert.deepEqual(d.start,q.scenarios.main.example[i-2].points);
}
writeFileSync(file('preview.html'),page);
console.log('Checked 8 scenarios × 12 players, 30 fixtures');
