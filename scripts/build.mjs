// docs/content içeriğinden sayfa iskeletlerini, site haritasını ve RSS'i yeniden üretir.
// Yönetim paneli bunu her kayıtta kendisi yapar; bu betik içerik elle düzenlendiğinde kullanılır:  node scripts/build.mjs
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {genAll} from '../docs/assets/gen.js';
const docs=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','docs');
const read=p=>JSON.parse(fs.readFileSync(path.join(docs,p),'utf8'));
const files=genAll(read('content/site.json'),read('content/index.json'));
for(const [p,c] of Object.entries(files)){const f=path.join(docs,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,c)}
console.log(Object.keys(files).length+' dosya üretildi');
