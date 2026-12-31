// Offline research only. 16.24 VN2 observations, no season or scoring dependencies.
import {readFileSync, statSync} from 'node:fs'
import {zstdDecompressSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'

function check(ok, message) {
  if (!ok) throw new Error(message)
}
const version = '16.24.845.1217'
const playerBase = 0x40000151
const killerCodes = [179,176,178,185,187,184,186,181,183,180]
const anchor = Buffer.from('aaaaaaaa', 'hex')
// Candidate tags inferred from repeated spell patterns. Do not carry across patches.
const tags = {
  Sona: {ced7f751:'Q',e0d7f751:'W','1fe5f751':'E',ced2d7f7:'R'},
  Morgana: {cfe0a316:'Q',e1e0a316:'W','9fe2a316':'E',ced3e0a3:'R'},
  Lux: {ce13173d:'R'}, // ignore simultaneous secondary signal
  Swain: {ceb3aca3:'R',ce9fc4f8:'R2'}
}
const effects = {Sona:{'04955519':'R',d885a4f2:'W'},Morgana:{'7d1c7b78':'E'}}
const ms = t => Math.round(t*1000)

function scan(body, visit) {
  let p=0, t=0, code=0, actor=0, n=0
  while (p<body.length) {
    const m=body.readUInt8(p++)
    if (m & 128) t+=body.readUInt8(p++)/1000
    else {t=body.readFloatLE(p); p+=4}
    if (m & 3) p+=4 // second clock in this build
    const len=m & 16 ? body.readUInt8(p++) : body.readUInt32LE(p)
    if (!(m & 16)) p+=4
    if (!(m & 64)) {code=body.readUInt16LE(p); p+=2}
    if (m & 32) actor=(actor+body.readInt8(p++))>>>0
    else {actor=body.readUInt32LE(p); p+=4}
    check(Number.isFinite(t) && t>=0 && p+len<=body.length,'Gói dữ liệu không hợp lệ')
    if ([197,958,901,311,1104,111,204].includes(code)) {
      visit(t,code,actor-playerBase,body.subarray(p,p+len))
    }
    p+=len
    n++
  }
  return n
}

export function analyze(b) {
  check(b.length>=275 && b.toString('hex',0,6)==='52494f540200','Cần ROFL v2')
  let p=15+b[14]
  check(b.toString('utf8',15,p)===version && b.toString('hex',6,14)==='952a718771a32af8','Bản game hoặc giao thức chưa hỗ trợ')
  const metaStart=b.length-4-b.readUInt32LE(b.length-4), end=metaStart-256
  check(end>p && b.length-metaStart<16777216,'Sai biên metadata')
  const meta=JSON.parse(b.toString('utf8',metaStart,b.length-4))
  const rows=JSON.parse(meta.statsJson)
  check(Number.isInteger(meta.gameLength) && meta.gameLength>0 && rows.length===10 &&
    rows.every((a,i)=>Number(a.TEAM)===(i<5?100:200) && /^[a-zA-Z0-9]+$/.test(a.SKIN)) &&
    new Set(rows.map(a=>a.SKIN)).size===10,'Chỉ hỗ trợ 5v5 có thứ tự đội chuẩn và tướng khác nhau')
  const name=i=>rows[i].SKIN
  const players=rows.map((a,i)=>({
    champion:name(i),team:Number(a.TEAM),role:a.TEAM_POSITION,
    kda:[0,0,0],before15:0,level6Ms:null,dead:[],casts:[],
    totals:Object.fromEntries([...'QWER'].map((key,j)=>[key,Number(a['SPELL'+(j+1)+'_CAST'])]))
  }))
  const kills=[], pending=[], buffs=[], pairs=[]
  let blocks=0, chunks=0, expanded=0, lastChunkId=0
  function visit(t,code,i,d) {
    if(i<0 || i>=10) {
      check(code!==197 && code!==958,'Không xác định được người chơi')
      return
    }
    const player=players[i], at=ms(t)
    if(code===958) pending.push({t,i})
    if(code===197) {
      const killer=killerCodes.indexOf(d.at(-2))
      check(pending.length>=2 && pending[0].i===i && pending.every(v=>v.t===t) &&
        pending.at(-1).i===killer && new Set(pending.map(v=>v.i)).size===pending.length &&
        pending.slice(1).every(v=>players[v.i].team!==player.team),'Chưa xác minh được thứ tự hạ gục')
      const assists=pending.slice(1,-1).map(v=>v.i)
      kills.push({ms:at,victim:name(i),killer:name(killer),assists:assists.map(name)})
      player.kda[1]++
      player.dead.push({from:at,to:null})
      players[killer].kda[0]++
      for(const j of assists) players[j].kda[2]++
      if(t<900) for(const v of pending.slice(1)) players[v.i].before15++
      pending.length=0
    }
    if (code===111 && player.dead.at(-1)?.to===null) player.dead.at(-1).to=at
    if (code===204 && d[1]===0xce) player.level6Ms=at
    if (code===901 && Object.hasOwn(tags,name(i))) {
      const pos=d.lastIndexOf(anchor)
      if(pos<0) return
      const tag=d.toString('hex',pos+20,pos+24)
      const slot=tags[name(i)][tag]
      if(slot) player.casts.push({ms:at,slot})
    }
    if(code===311 && d.length>=12) buffs.push({ms:at,i,tag:d.toString('hex',d.length-9,d.length-5)})
    if(code===1104 && d.length>=20 && ['33e7c0','b0e7c0'].includes(d.toString('hex',1,4))) {
      pairs.push({ms:at,i,key:d.toString('hex',1,20)})
    }
  }
  while (p<end) {
    check(p+18<=end && b[p+17]===4,'Sai tiêu đề khối')
    const id=b.readUInt32LE(p), type=b[p+8], size=b.readUInt32LE(p+9), packed=b.readUInt32LE(p+13)
    p+=18
    const next=p+(packed||size)
    expanded+=size
    check(next<=end && size<=16777216 && expanded<=536870912,'Sai kích thước khối')
    if(type===1) {
      check(id===chunks+3,'Luồng trận đấu bị ngắt')
      const raw=b.subarray(p,next)
      const body=packed ? zstdDecompressSync(raw,{maxOutputLength:Math.max(size,1)}) : raw
      check(body.length===size,'Giải nén sai kích thước')
      blocks+=scan(body,visit)
      chunks++
      lastChunkId=id
    }
    p=next
  }
  check(chunks && lastChunkId===meta.lastGameChunkId && !pending.length,'Thiếu dữ liệu cuối trận')
  for(const [i,player] of players.entries()) {
    const row=rows[i]
    const stats=['CHAMPIONS_KILLED','NUM_DEATHS','ASSISTS','Missions_TakedownsBefore15Min']
    check(stats.every((k,j)=>Number(row[k])===[...player.kda,player.before15][j]),'Sai đối chiếu KDA hoặc mốc 15 phút của '+name(i))
    if(!Object.hasOwn(tags,name(i))) continue
    player.coverage={}
    for(const slot of new Set(Object.values(tags[name(i)]).map(x=>x[0]))) {
      player.coverage[slot]={observed:player.casts.filter(c=>c.slot[0]===slot).length,metadata:player.totals[slot]}
    }
    for(const c of player.casts) {
      const {slot,ms:at}=c
      if(!Object.hasOwn(effects,name(i)) || !Object.values(effects[name(i)]).includes(slot)) continue
      const enemy=slot==='R'
      const matches=buffs.filter(e=>effects[name(i)][e.tag]===slot &&
        (players[e.i].team!==player.team)===enemy && e.ms>=at && e.ms<=at+(enemy?1200:0))
      c.candidateTargets=matches.map(e=>name(e.i))
      if(name(i)==='Morgana') {
        const start=pairs.filter(e=>e.ms===at && e.i===i && e.key.startsWith('33e7c0'))
        const targets=pairs.filter(e=>e.ms===at && start.some(s=>e.key==='b0'+s.key.slice(2)))
        c.paired=matches.length===1 && targets.length===1 && targets[0].i===matches[0].i
        if (!c.paired) c.candidateTargets=[]
      }
    }
  }
  return {version,durationMs:meta.gameLength,chunks,blocks,verified:'K/D/A + takedowns before 15 min',experimental:['cast times','targets','respawns','level 6'],players,kills}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    check(process.argv.length===3,'node doc-replay.mjs <trận.rofl>')
    const file=process.argv[2]
    check(statSync(file).size<=268435456,'File lớn hơn 256 MiB')
    console.log(JSON.stringify(analyze(readFileSync(file)),null,2))
  } catch(e) {console.error(e.message);process.exitCode=1}
}
