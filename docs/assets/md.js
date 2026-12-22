// Doktrinoloji: yazı gövdesi için küçük Markdown işleyici. Site ve yönetim paneli ortak kullanır.
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export const ENGINE_NAMES={'tehlike-bolgesi':'Tehlike bölgesi simülatörü','gauss':'Gauss eliminasyonu motoru'};

const safeUrl=u=>{u=String(u).trim();const m=u.match(/^([a-z][a-z0-9+.-]*):/i);return !m||/^(https?|mailto)$/i.test(m[1])?u:'#'};

function inline(src,o){
  const keep=[];const put=h=>`\u0000${keep.push(h)-1}\u0000`;
  let s=src.replace(/`([^`]+)`/g,(_,c)=>put(`<code>${esc(c)}</code>`));
  s=s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,(_,a,u)=>put(`<img src="${esc(o.img(safeUrl(u)))}" alt="${esc(a)}" loading="lazy">`));
  s=s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(_,t,u)=>{const url=safeUrl(u);return put(`<a href="${esc(url)}"${/^https?:/i.test(url)?' target="_blank" rel="noopener"':''}>`)+t+put('</a>')});
  s=esc(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\s][^*\n]*)\*/g,'<em>$1</em>');
  return s.replace(/\u0000(\d+)\u0000/g,(_,i)=>keep[i]);
}

function customEngine(html,title){
  const doc=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html{color-scheme:light dark}body{margin:0;padding:4px;font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}</style></head><body>${html}<script>const s=()=>parent.postMessage({dokH:Math.ceil(document.body.getBoundingClientRect().height)},'*');new ResizeObserver(s).observe(document.body);addEventListener('load',s);s()<\/script></body></html>`;
  return `<div class="engine custom"><div class="ehead"><b>${esc(title||'Etkileşimli motor')}</b><small>Yazarın eklediği etkileşimli motor</small></div><iframe sandbox="allow-scripts" title="${esc(title||'Etkileşimli motor')}" srcdoc="${esc(doc)}"></iframe></div>`;
}

const BLOCK=/^(```|#{1,4}\s|>\s?|\s*[-*]\s+|\s*\d+[.)]\s+|\[\[motor:|(-{3,}|\*{3,})\s*$|!\[[^\]]*\]\([^)]*\)\s*$)/;

export function render(md,opt={}){
  const o={img:u=>u,...opt};
  const L=String(md||'').replace(/\r\n?/g,'\n').split('\n');const out=[];let i=0,first=true,m;
  while(i<L.length){
    const l=L[i];
    if(!l.trim()){i++;continue}
    if((m=l.match(/^```\s*([\w-]+)?\s*(.*)$/))){
      const buf=[];i++;while(i<L.length&&!/^```\s*$/.test(L[i]))buf.push(L[i++]);i++;
      out.push(m[1]==='motor'?customEngine(buf.join('\n'),m[2].trim()):`<pre><code>${esc(buf.join('\n'))}</code></pre>`);continue}
    if((m=l.match(/^\[\[motor:([\w-]+)\]\]\s*$/))){out.push(`<div class="engine" data-engine="${m[1]}"></div>`);i++;continue}
    if((m=l.match(/^(#{1,4})\s+(.*)$/))){const n=m[1].length>2?3:2;out.push(`<h${n}>${inline(m[2],o)}</h${n}>`);i++;continue}
    if(/^(-{3,}|\*{3,})\s*$/.test(l)){out.push('<hr>');i++;continue}
    if(/^>\s?/.test(l)){const b=[];while(i<L.length&&/^>\s?/.test(L[i]))b.push(L[i++].replace(/^>\s?/,''));out.push(`<blockquote>${inline(b.join(' '),o)}</blockquote>`);continue}
    if(/^\s*[-*]\s+/.test(l)){const b=[];while(i<L.length&&/^\s*[-*]\s+/.test(L[i]))b.push(`<li>${inline(L[i++].replace(/^\s*[-*]\s+/,''),o)}</li>`);out.push(`<ul>${b.join('')}</ul>`);continue}
    if(/^\s*\d+[.)]\s+/.test(l)){const b=[];while(i<L.length&&/^\s*\d+[.)]\s+/.test(L[i]))b.push(`<li>${inline(L[i++].replace(/^\s*\d+[.)]\s+/,''),o)}</li>`);out.push(`<ol>${b.join('')}</ol>`);continue}
    if((m=l.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/))){
      out.push(`<figure><img src="${esc(o.img(safeUrl(m[2])))}" alt="${esc(m[1])}" loading="lazy">${m[3]||m[1]?`<figcaption>${esc(m[3]||m[1])}</figcaption>`:''}</figure>`);i++;continue}
    const b=[l];i++;while(i<L.length&&L[i].trim()&&!BLOCK.test(L[i]))b.push(L[i++]);
    out.push(`<p${first?' class="lead"':''}>${inline(b.join(' '),o)}</p>`);first=false;
  }
  return out.join('\n');
}

// Yazıdaki ilk motorun adı (kartlardaki "Etkileşimli" etiketi için)
export function engineLabel(md){
  const m=String(md||'').match(/^\[\[motor:([\w-]+)\]\]\s*$|^```\s*motor\s*(.*)$/m);
  if(!m)return '';
  return m[1]?(ENGINE_NAMES[m[1]]||'Etkileşimli motor'):(m[2].trim()||'Etkileşimli motor');
}
// 1011 kuralı: en fazla 1000 kelime, 1 başlık (yalnızca yazının başlığı), 1 görsel (kapak)
export const WORD_LIMIT=1000;
export const wordCount=md=>String(md||'').replace(/```[\s\S]*?```/g,' ').replace(/^\[\[motor:[\w-]+\]\]\s*$/gm,' ').replace(/\]\([^)]*\)/g,' ').split(/\s+/).filter(w=>/[\p{L}\p{N}]/u.test(w)).length;
const prose=md=>String(md||'').replace(/```[\s\S]*?```/g,'');
export const hasHeading=md=>/^#{1,6}\s+\S/m.test(prose(md));
export const hasInlineImage=md=>/!\[[^\]]*\]\([^)]*\)/.test(prose(md));
export const readMinutes=md=>Math.max(1,Math.round(wordCount(md)/200));

const MONTHS=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
export const trDate=iso=>{const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${+m[3]} ${MONTHS[+m[2]-1]} ${m[1]}`:''};
