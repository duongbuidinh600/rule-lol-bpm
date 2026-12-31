import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const boxes={};
const env={document:{getElementById:id=>boxes[id]??={},querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},location:{hash:''}};
const script=readFileSync(new URL('preview.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
vm.runInNewContext(script,env);
assert(boxes.board.innerHTML.includes('1.013,47'));
assert(boxes.board.innerHTML.includes('992,69'));
for(let pct=0;pct<=100;pct+=5){
  env.show(pct);
  assert.equal((boxes.players.innerHTML.match(/<details /g)||[]).length,12);
  assert.equal((boxes.players.innerHTML.match(/<tr>/g)||[]).length,104);
  assert.equal((boxes.board.innerHTML.match(/<tr>/g)||[]).length,13);
  assert(!/NaN|undefined/.test(JSON.stringify(boxes)));
}
console.log('Đã kiểm tra 21 mức giảm, mỗi mức có 12 người và 40 lượt.');
