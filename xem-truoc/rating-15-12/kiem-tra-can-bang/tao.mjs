import {readFileSync,writeFileSync} from 'node:fs';
const file=p=>new URL(p,import.meta.url),read=p=>readFileSync(file(p),'utf8');
let html=read('mau.html');
const image=readFileSync(file('../../../site-bxh-lol/dist/assets/rift-background.jpg')).toString('base64');
for(const [key,value] of Object.entries({IMAGE:image,APP:read('app.js'),MODEL:read('model.cjs'),DATA:read('roster.json'),STATS:read('doi-chieu.json')}))
 html=html.replace('@@'+key+'@@',()=>value);
writeFileSync(file('preview.html'),html);
