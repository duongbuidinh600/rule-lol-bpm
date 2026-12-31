import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {analyze} from './doc-replay.mjs'

const dir=process.argv[2]
assert.ok(dir,'Cần đường dẫn thư mục có hai replay mẫu')
for(const [id,n,champ,counts] of [
  ['VN2-1667733540',65,'Sona',[59,82,47,8]],
  ['VN2-1667767677',66,'Morgana',[43,71,27,6]]
]) {
  const file=join(dir,id+'.rofl')
  const raw=readFileSync(file)
  const result=analyze(raw)
  assert.equal(result.kills.length,n)
  const sp=result.players.find(p=>p.champion===champ)
  assert.deepEqual(Array.from('QWER',s=>sp.coverage[s].observed),counts)
  if(champ==='Morgana') {
    const e=sp.casts.filter(c=>c.slot==='E')
    assert.ok(e.every(c=>c.paired))
    assert.equal(e.filter(c=>c.candidateTargets[0]==='Tristana').length,8)
    assert.equal(result.kills.filter(k=>k.ms===790642).length,2)
  } else {
    assert.equal(sp.coverage.R.metadata,10)
    assert.deepEqual(sp.casts.find(c=>c.slot==='R').candidateTargets,['MissFortune'])
  }
  assert.equal(execFileSync(process.execPath,[join(import.meta.dirname,'xem-pha.mjs'),file],{encoding:'utf8'}),
    readFileSync(join(import.meta.dirname,id+'.md'),'utf8'))
  assert.throws(()=>analyze(raw.subarray(0,100)))
  raw[15]^=1
  assert.throws(()=>analyze(raw),/chưa hỗ trợ/)
  raw[15]^=1
  const start=raw.length-4-raw.readUInt32LE(raw.length-4)
  const meta=JSON.parse(raw.toString('utf8',start,raw.length-4))
  const stats=JSON.parse(meta.statsJson)
  stats[0].ASSISTS='999'
  meta.statsJson=JSON.stringify(stats)
  const body=Buffer.from(JSON.stringify(meta))
  const length=Buffer.alloc(4)
  length.writeUInt32LE(body.length)
  assert.throws(()=>analyze(Buffer.concat([raw.subarray(0,start),body,length])),/Sai đối chiếu/)
  console.log(id,'OK')
}
