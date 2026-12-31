import {readFileSync,writeFileSync} from 'node:fs';
import {band,evaluate} from './model.cjs';
import assert from 'node:assert/strict';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const {roster}=JSON.parse(read('./roster.json'));
const input=JSON.parse(read('../mo-phong-b/dau-vao.json'));
const map=new Map(roster.map(p=>[p.id,p]));
const scores=new Map();
function estimate(ids){
 const key=ids.slice().sort().join(',');
 if(!scores.has(key))scores.set(key,evaluate(ids.map(i=>map.get(i))).avg);
 return scores.get(key);
}
const stats=['before','after'].map(()=>Array.from({length:3},()=>({n:0,off:0})));
function record(ten,actual,balanced){
 const estimated=estimate(ten.slice(0,5))-estimate(ten.slice(5));
 for(const [i,d] of [estimated,actual].entries()){
  const t=stats[i][band(d)]; t.n++; t.off+=1-balanced;
 }
}
// Reuse the historical simulator, keeping the scoring, RNG and ranking intact.
const src=read('../mo-phong-b/mo-phong.mjs');
const core=src.slice(src.indexOf('const methods='),src.indexOf('const out={N,SEED'))
 .replace('const c=curves[d][h];','if(h===2)record(ten,slotDiff(ten.map((i,k)=>pref[i][k%5])),balanced); const c=curves[d][h];');
const run=new Function('input','assert','record',core+'\nreturn simulate("main").result[2].fair;');
const fair=run(input,assert,record);
for(const row of stats){
 assert.equal(row.reduce((a,t)=>a+t.n,0),60000);
 assert(Math.abs(row.reduce((a,t)=>a+t.off,0)/60000+fair-1)<1e-8);
}
console.log({fair},JSON.stringify(stats));
writeFileSync(new URL('./doi-chieu.json',import.meta.url),JSON.stringify(stats,null,2));
