// Yayındaki içeriği veritabanından docs/content içine kopyalar ve sayfaları yeniden üretir:  node scripts/sync.mjs
// Böylece arama motorları hazır sayfaları görür ve veritabanı kapalıyken de site okunabilir.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {DB} from '../docs/assets/db.config.js';
if(!DB.url){console.log('Veritabanı tanımlı değil, atlandı.');process.exit(0)}
const docs=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','docs','content');
const get=async q=>{const r=await fetch(`${DB.url}/rest/v1/${q}`,{headers:{apikey:DB.key},signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`${q}: ${r.status} ${await r.text()}`);return r.json()};
const J=o=>JSON.stringify(o,null,2)+'\n';
const {site,articles}=await get('rpc/public_site');
if(!site)throw new Error('Site ayarları okunamadı');
const bodies=[];
for(let i=0;i<articles.length;i+=50){
  const part=articles.slice(i,i+50).map(a=>a.slug);
  bodies.push(...await get(`articles?status=eq.published&select=slug,body&slug=in.(${part.join(',')})`));
}
const body=Object.fromEntries(bodies.map(b=>[b.slug,b.body]));
// Adresler dosya yolu olarak kullanılır, bu yüzden biçimi burada da doğrulanır
const ready=articles.filter(a=>/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)&&a.slug in body);
const dir=path.join(docs,'yazilar');fs.mkdirSync(dir,{recursive:true});
for(const f of fs.readdirSync(dir))if(!ready.some(a=>a.slug+'.json'===f))fs.rmSync(path.join(dir,f));
for(const a of ready)fs.writeFileSync(path.join(dir,a.slug+'.json'),J({...a,body:body[a.slug]}));
fs.writeFileSync(path.join(docs,'site.json'),J(site));
fs.writeFileSync(path.join(docs,'index.json'),J({articles:ready}));
console.log(ready.length+' yazı kopyalandı');
await import('./build.mjs');
