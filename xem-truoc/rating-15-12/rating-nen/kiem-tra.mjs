import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const boxes={};
const env={document:{getElementById:id=>boxes[id]??={},querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},location:{hash:''}};
const script=readFileSync(new URL('preview.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
vm.runInNewContext(script,env);
assert(boxes.board.innerHTML.includes('1.025,03'));
assert(boxes.board.innerHTML.includes('977,81'));
assert(boxes.notice.innerHTML.includes('Lâm'));
assert(boxes.notice.innerHTML.includes('Hải'));
for (const kind of ['direct','blend'])for(let i=0;i<=20;i++){
  env.show(kind,i);
  assert.equal((boxes.players.innerHTML.match(/<details /g)||[]).length,12);
  assert.equal((boxes.players.innerHTML.match(/<tr>/g)||[]).length,52);
  assert.equal((boxes.board.innerHTML.match(/<tr>/g)||[]).length,13);
  assert.equal((boxes.profiles.innerHTML.match(/class="badge/g)||[]).length,60);
  assert(!/NaN|undefined/.test(JSON.stringify(boxes)));
}
const q=JSON.parse(readFileSync(new URL('ket-qua.json',import.meta.url),'utf8'));
assert.deepEqual(q.current[1].board.map(x=>Math.round(x.base)),[1007,1017,1015,1027,978,984,990,992,1012,995,1004,984]);
assert.deepEqual(q.current[1].board.map(x=>x.rank),[4,1,3,2,6,8,10,11,5,9,7,12]);
console.log('✓ 2 cách tính × 21 mức, 12 người, 60 đánh giá và 40 lượt mỗi phương án');
