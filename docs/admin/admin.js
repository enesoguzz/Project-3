// Doktrinoloji yönetim paneli. Sunucu yoktur: içerik, GitHub API'si üzerinden doğrudan depoya kaydedilir
// ve GitHub Pages siteyi bir iki dakika içinde yeniden yayımlar.
import {render,esc,engineLabel,readMinutes,trDate,ENGINE_NAMES,WORD_LIMIT,wordCount,hasHeading,hasInlineImage} from '../assets/md.js?v=8';
import {genAll} from '../assets/gen.js?v=8';
import {COVERS} from '../assets/covers.js?v=8';
import {ENGINES} from '../assets/engines.js?v=8';
import {CFG} from './config.js?v=8';

const $=id=>document.getElementById(id);
const root=$('root');
const J=o=>JSON.stringify(o,null,2)+'\n';
const R=`/repos/${CFG.owner}/${CFG.repo}`;
const API='https://api.github.com';
let token=localStorage.getItem('dok_token')||sessionStorage.getItem('dok_token')||'';
let site=null,index=null,dirty=false,ed=null;
const pending={};   // bu oturumda yüklenen görseller: yol -> {b64,url,done}

/* ---------- yardımcılar ---------- */
function toast(msg,err){const d=document.createElement('div');if(err)d.className='err';d.textContent=msg;$('toast').append(d);setTimeout(()=>d.remove(),err?9000:5000)}
function busy(text){document.querySelector('.busy')?.remove();if(text){const d=document.createElement('div');d.className='busy';d.textContent=text;document.body.append(d)}}
const slugify=s=>String(s).toLocaleLowerCase('tr').replace(/[çğıöşü]/g,c=>({ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u'}[c])).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70).replace(/-+$/,'');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const src=p=>!p?'':pending[p]?pending[p].url:/^(https?:|data:|blob:|\/)/.test(p)?p:'../'+p;
const au=k=>site.authors[k]||{name:'(yazar seçilmedi)',role:'',color:'#5f6068',bio:'',photo:''};
const av=k=>{const u=au(k);return u.photo?`<img class="av" src="${esc(src(u.photo))}" alt="">`:`<span class="av" style="background:${esc(u.color)}">${esc(u.name.split(/\s+/).map(s=>s[0]).slice(0,2).join(''))}</span>`};
const coverArt=c=>!c?'<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice"><rect width="800" height="500" fill="#20232d"/><rect x="60" y="360" width="300" height="10" fill="#fff" opacity=".9"/><rect x="60" y="388" width="180" height="10" fill="#fff" opacity=".45"/></svg>':c.startsWith('builtin:')?(COVERS[c.slice(8)]||''):`<img src="${esc(src(c))}" alt="">`;

function friendly(e){
  if(e.status===401)return 'Erişim anahtarı geçersiz ya da süresi dolmuş. Çıkış yapıp yeni bir anahtarla girin.';
  if(e.status===403||e.status===404)return 'Bu işlem için yetki yok. Anahtarın bu depo için "Contents: Read and write" izni olduğundan emin olun.';
  if(e.status===409||e.status===422)return 'Aynı anda başka bir değişiklik yapılmış. Lütfen tekrar deneyin.';
  if(e instanceof TypeError)return 'GitHub\'a ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return e.message||'Beklenmeyen bir hata oluştu.';
}

/* ---------- GitHub ---------- */
async function gh(path,o={}){
  const r=await fetch(API+path,{method:o.method||'GET',cache:'no-store',headers:{Accept:o.raw?'application/vnd.github.raw+json':'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28',...(o.body?{'Content-Type':'application/json'}:{})},body:o.body?JSON.stringify(o.body):undefined});
  if(!r.ok){const e=new Error((await r.json().catch(()=>({}))).message||r.statusText);e.status=r.status;throw e}
  return o.raw?r.text():r.json();
}
const readFile=(p,ref)=>gh(`${R}/contents/${CFG.root}/${p}?ref=${encodeURIComponent(ref)}`,{raw:true});
const headSha=async()=>(await gh(`${R}/git/ref/heads/${CFG.branch}`)).object.sha;

async function load(){
  const head=await headSha();
  [site,index]=(await Promise.all([readFile('content/site.json',head),readFile('content/index.json',head)])).map(t=>JSON.parse(t));
}

// Tek bir commit: değişiklik güncel içeriğin üzerine uygulanır, üretilen dosyalar (sayfalar, site haritası, RSS) yenilenir.
async function commit(message,mutate,tries=2){
  const head=await headSha();
  const [s,ix]=(await Promise.all([readFile('content/site.json',head),readFile('content/index.json',head)])).map(t=>JSON.parse(t));
  const pub=x=>x.articles.filter(a=>a.status==='published').map(a=>a.slug);
  const before=pub(ix);
  const ch=await mutate(s,ix)||{};
  ix.articles.sort((a,b)=>b.date.localeCompare(a.date));
  const files={...(ch.files||{}),'content/site.json':J(s),'content/index.json':J(ix),...genAll(s,ix)};
  const tree=Object.entries(files).map(([p,content])=>({path:`${CFG.root}/${p}`,mode:'100644',type:'blob',content}));
  const used=[J(s),J(ix),...Object.values(ch.files||{})].join('\n');
  const media=Object.keys(pending).filter(p=>!pending[p].done&&used.includes(p));
  for(const p of media){const b=await gh(`${R}/git/blobs`,{method:'POST',body:{content:pending[p].b64,encoding:'base64'}});tree.push({path:`${CFG.root}/${p}`,mode:'100644',type:'blob',sha:b.sha})}
  const after=pub(ix);
  const del=[...(ch.del||[]),...before.filter(x=>!after.includes(x)).map(x=>`yazi/${x}/index.html`)];
  for(const p of del)tree.push({path:`${CFG.root}/${p}`,mode:'100644',type:'blob',sha:null});
  try{
    const base=(await gh(`${R}/git/commits/${head}`)).tree.sha;
    const t=await gh(`${R}/git/trees`,{method:'POST',body:{base_tree:base,tree}});
    const c=await gh(`${R}/git/commits`,{method:'POST',body:{message,tree:t.sha,parents:[head]}});
    await gh(`${R}/git/refs/heads/${CFG.branch}`,{method:'PATCH',body:{sha:c.sha}});
  }catch(e){
    if(tries>1&&(e.status===409||e.status===422))return commit(message,mutate,tries-1);
    throw e;
  }
  media.forEach(p=>pending[p].done=true);
  site=s;index=ix;
}
async function run(text,fn,okMsg){
  busy(text);
  try{await fn();if(okMsg)toast(okMsg);return true}
  catch(e){console.error(e);toast(friendly(e),true);return false}
  finally{busy('')}
}
const LIVE='Kaydedildi. Site bir iki dakika içinde güncellenir.';

/* ---------- görseller ---------- */
async function shrink(file,max,square){
  if(/svg|gif/.test(file.type))return file;
  const bmp=await createImageBitmap(file);
  let w=bmp.width,h=bmp.height,sx=0,sy=0,sw=w,sh=h;
  if(square){const s=Math.min(w,h);sx=(w-s)/2;sy=(h-s)/2;sw=sh=s;w=h=Math.min(s,max)}
  else{const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k)}
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bmp,sx,sy,sw,sh,0,0,w,h);
  return new Promise(r=>c.toBlob(r,'image/jpeg',.86));
}
const b64=blob=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(blob)});
async function addMedia(file,max=1800,square=false){
  if(!file.type.startsWith('image/'))throw new Error('Lütfen bir görsel dosyası seçin.');
  if(file.size>15e6)throw new Error('Görsel 15 MB\'tan büyük olamaz.');
  const blob=await shrink(file,max,square);
  const ext=blob.type==='image/svg+xml'?'svg':blob.type==='image/gif'?'gif':'jpg';
  const path=`media/${new Date().getFullYear()}/${slugify(file.name.replace(/\.\w+$/,''))||'gorsel'}-${Math.random().toString(36).slice(2,7)}.${ext}`;
  pending[path]={b64:await b64(blob),url:URL.createObjectURL(blob),done:false};
  return path;
}
function pickImage(cb,max,square){
  const i=document.createElement('input');i.type='file';i.accept='image/*';
  i.onchange=async()=>{if(!i.files[0])return;try{cb(await addMedia(i.files[0],max,square))}catch(e){toast(e.message,true)}};
  i.click();
}

/* ---------- çerçeve ---------- */
const LOGO=`<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#1a2ad1"/><path d="M9 8h6.5a8 8 0 0 1 0 16H9z" fill="none" stroke="#fff" stroke-width="3"/><rect x="13" y="13.5" width="5" height="5" fill="#fff"/></svg>`;
function frame(tab,html){
  root.innerHTML=`<div class="atop"><a class="logo" href="#yazilar">${LOGO}YÖNETİM</a>
  ${[['yazilar','Yazılar'],['yazarlar','Yazarlar'],['ayarlar','Ayarlar']].map(([k,t])=>`<a class="t${k===tab?' on':''}" href="#${k}">${t}</a>`).join('')}
  <div class="sp"><a class="lk" href="../" target="_blank" rel="noopener">Siteyi aç ↗</a><button class="lk" id="out">Çıkış</button></div></div>
  <div class="apage">${html}</div>`;
  $('out').onclick=()=>{if(dirty&&!confirm('Kaydedilmemiş değişiklikler var. Yine de çıkılsın mı?'))return;localStorage.removeItem('dok_token');sessionStorage.removeItem('dok_token');token='';site=null;dirty=false;route()};
}

/* ---------- giriş ---------- */
// Anahtarı ve içeriği doğrular; sorun varsa açıklamasını döndürür.
async function enter(){
  try{await gh(R)}catch(e){return e.status===404||e.status===403?'Bu anahtarla depoya erişilemiyor. Anahtarın doğru depo için oluşturulduğundan emin olun.':friendly(e)}
  try{await load()}catch(e){return e.status===404?`Site içeriği "${CFG.branch}" dalında bulunamadı. Site dosyaları henüz bu dala eklenmemiş olabilir.`:friendly(e)}
  return '';
}
function viewLogin(msg){
  root.innerHTML=`<div class="login"><a class="logo" href="../">${LOGO}DOKTRİNOLOJİ</a>
  <h1>Yönetim paneli</h1>
  <p style="color:var(--mute)">Yazılar doğrudan sitenin GitHub deposuna (<b>${esc(CFG.owner)}/${esc(CFG.repo)}</b>) kaydedilir. Giriş için bu depoya yazma izni olan bir GitHub erişim anahtarı gerekir. Anahtar yalnızca bu tarayıcıda saklanır ve GitHub dışında hiçbir yere gönderilmez.</p>
  <div class="panel" style="margin-top:20px"><form id="lf">
    <label class="fld">GitHub erişim anahtarı<input id="tk" type="password" autocomplete="off" placeholder="github_pat_…" required></label>
    <label class="chk"><input type="checkbox" id="rm" checked>Bu cihazda beni hatırla</label>
    <button class="btn acc" type="submit">Giriş yap</button>
    <div id="lerr" style="margin-top:14px">${msg?`<div class="warn">${esc(msg)}</div>`:''}</div>
  </form></div>
  <details class="help" open><summary>Anahtar nasıl alınır?</summary><ol style="margin-top:10px">
    <li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub'da yeni bir "fine-grained" anahtar oluşturma sayfasını</a> açın.</li>
    <li><b>Repository access</b> bölümünde <b>Only select repositories</b> seçip <b>${esc(CFG.repo)}</b> deposunu işaretleyin.</li>
    <li><b>Permissions → Repository permissions → Contents</b> iznini <b>Read and write</b> yapın.</li>
    <li>Anahtarı oluşturup buraya yapıştırın. Her yazarın kendi GitHub hesabı ve depoda yazma yetkisi olmalıdır.</li></ol></details></div>`;
  $('lf').onsubmit=async e=>{e.preventDefault();token=$('tk').value.trim();if(!token)return;
    busy('Giriş yapılıyor…');const m=await enter();busy('');
    if(m){token='';$('lerr').innerHTML=`<div class="warn">${esc(m)}</div>`;return}
    ($('rm').checked?localStorage:sessionStorage).setItem('dok_token',token);route()};
}

/* ---------- yazılar ---------- */
function viewList(){
  const A=index.articles;
  frame('yazilar',`<div class="ah"><div><h1>Yazılar</h1><p>${A.filter(a=>a.status==='published').length} yayında, ${A.filter(a=>a.status!=='published').length} taslak</p></div><a class="btn acc" href="#yeni">+ Yeni yazı</a></div>
  ${A.length?`<table class="tbl"><thead><tr><th>Başlık</th><th class="hm">Yazar</th><th class="hm">Kategori</th><th class="hm">Tarih</th><th>Durum</th><th></th></tr></thead><tbody>
  ${A.map(a=>`<tr><td class="ti"><a href="#yaz/${esc(a.slug)}">${esc(a.title)}</a><small>/yazi/${esc(a.slug)}/</small></td><td class="hm">${esc(au(a.author).name)}</td><td class="hm">${esc(a.cat)}</td><td class="hm">${trDate(a.date)}</td>
  <td><span class="st ${a.status==='published'?'published':'draft'}">${a.status==='published'?'Yayında':'Taslak'}</span>${a.featured?'<span class="st x">Öne çıkan</span>':''}${a.sample?'<span class="st x">Örnek</span>':''}</td>
  <td><div class="acts"><a class="btn ghost sm" href="#yaz/${esc(a.slug)}">Düzenle</a><button class="btn danger sm" data-del="${esc(a.slug)}">Sil</button></div></td></tr>`).join('')}</tbody></table>`
  :`<div class="empty">Henüz yazı yok. İlk yazınızı eklemek için "Yeni yazı"ya tıklayın.</div>`}
  ${A.some(a=>a.sample)?`<p class="hint" style="margin-top:14px">"Örnek" etiketli yazılar tasarımı göstermek için eklendi. Kendi yazılarınızı ekledikçe bunları silebilirsiniz.</p>`:''}`);
  root.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{
    const a=index.articles.find(x=>x.slug===b.dataset.del);
    if(!confirm(`"${a.title}" kalıcı olarak silinsin mi?`))return;
    await run('Siliniyor…',()=>commit(`Yazı silindi: ${a.title}`,(s,ix)=>{const had=ix.articles.some(x=>x.slug===a.slug);ix.articles=ix.articles.filter(x=>x.slug!==a.slug);return {del:had?[`content/yazilar/${a.slug}.json`]:[]}}),'Yazı silindi.');
    viewList();
  });
}

/* ---------- editör ---------- */
const TEMPLATE='```motor Motorun başlığı\n<p>Değer: <b id="v">50</b></p>\n<input type="range" id="r" min="0" max="100" value="50" style="width:100%">\n<script>r.oninput=()=>v.textContent=r.value<\/script>\n```';
async function viewEdit(slug){
  if(slug){
    const m=index.articles.find(a=>a.slug===slug);if(!m){location.hash='#yazilar';return}
    busy('Yazı açılıyor…');
    try{ed={orig:slug,a:{body:'',...JSON.parse(await readFile(`content/yazilar/${slug}.json`,CFG.branch)),...m}}}
    catch(e){busy('');toast(friendly(e),true);location.hash='#yazilar';return}
    busy('');
  }else ed={orig:null,a:{slug:'',title:'',dek:'',cat:site.categories[0]||'',author:Object.keys(site.authors)[0]||'',date:today(),cover:'',status:'draft',featured:false,body:''}};
  const a=ed.a,isNew=!ed.orig;
  frame('yazilar',`<div class="ah"><div><h1>${isNew?'Yeni yazı':'Yazıyı düzenle'}</h1><p><b>1011 kuralı:</b> en fazla ${WORD_LIMIT} kelime, 1 başlık, 1 görsel. ${isNew?'Taslak olarak kaydedebilir ya da doğrudan yayımlayabilirsiniz.':`Durum: ${a.status==='published'?'Yayında':'Taslak'}`}</p></div>
  <div class="savebar"><a class="btn ghost" href="#yazilar">Vazgeç</a><button class="btn ghost" id="sd">${a.status==='published'?'Yayından kaldır':'Taslak kaydet'}</button><button class="btn acc" id="sp">${a.status==='published'?'Güncelle':'Yayımla'}</button></div></div>
  <div class="edgrid"><div class="panel">
    <label class="fld">Başlık<input id="e-title" value="${esc(a.title)}" placeholder="Yazının başlığı"></label>
    <label class="fld">Özet<small>Kartlarda ve paylaşım önizlemelerinde görünür. Bir iki cümle.</small><textarea id="e-dek" style="min-height:80px">${esc(a.dek)}</textarea></label>
    <label class="fld">Yazının adresi<small>${isNew?'Başlıktan otomatik oluşur. Yayımlandıktan sonra değiştirilemez.':'Bağlantılar bozulmasın diye değiştirilemez.'}</small><input id="e-slug" value="${esc(a.slug)}" ${isNew?'':'disabled'} placeholder="yazinin-adresi"></label>
    <div class="frow">
      <label class="fld">Yazar<select id="e-author">${Object.entries(site.authors).map(([k,u])=>`<option value="${esc(k)}"${k===a.author?' selected':''}>${esc(u.name)}</option>`).join('')}</select></label>
      <label class="fld">Kategori<select id="e-cat">${[...new Set([...site.categories,a.cat].filter(Boolean))].map(c=>`<option${c===a.cat?' selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="fld">Tarih<input id="e-date" type="date" value="${esc(a.date)}"></label>
    </div>
    <div class="fld">Görsel<small>Her yazının tek bir görseli olur. Konuyu bir bakışta özetleyen, sade ve yormayan bir görsel seçin.</small><div class="covpick"><div class="cov" id="e-cov"></div><div><button class="btn ghost sm" id="e-up" type="button">Görsel yükle</button> <button class="btn ghost sm" id="e-rm" type="button">Kaldır</button><div class="hint" style="margin-top:8px">Yatay bir görsel seçin. Otomatik küçültülür.</div></div></div></div>
    <label class="chk"><input type="checkbox" id="e-feat"${a.featured?' checked':''}>Ana sayfadaki büyük slaytta öne çıkar</label>
    <div class="fld" style="margin-bottom:0">Yazı
      <div><div class="tb" role="toolbar" aria-label="Biçimlendirme">
        <button type="button" data-w="**|**|kalın" title="Kalın"><b>K</b></button><button type="button" data-w="*|*|italik" title="İtalik"><i>İ</i></button>
        <button type="button" data-l="> " title="Öne çıkan alıntı">Alıntı</button><button type="button" data-l="- " title="Madde listesi">Liste</button>
        <button type="button" data-w="[|](https://)|bağlantı metni" title="Bağlantı">Bağlantı</button>
        <select id="e-eng" aria-label="Motor ekle"><option value="">Motor ekle…</option>${Object.entries(ENGINE_NAMES).map(([k,n])=>`<option value="${k}">${esc(n)}</option>`).join('')}<option value="ozel">Kendi motorum (HTML)</option></select>
      </div><textarea id="body-in" spellcheck="true" placeholder="Yazınızı buraya yazın…">${esc(a.body)}</textarea><div class="wc" id="e-wc" aria-live="polite"></div></div>
      <details class="help"><summary>Yazım ipuçları</summary><ul>
        <li>Paragrafları boş bir satırla ayırın. İlk paragraf büyük baş harfle başlar.</li>
        <li><code>**kalın**</code>, <code>*italik*</code>, <code>&gt; alıntı</code>, <code>- madde</code>, <code>[metin](https://adres)</code></li>
        <li><b>1011 kuralı:</b> her yazı en fazla ${WORD_LIMIT} kelime, 1 başlık ve 1 görselden oluşur. Bu yüzden yazının içine ara başlık ya da ek görsel eklenmez.</li>
        <li>Kendi motorunuz, <code>\`\`\`motor Başlık</code> ile başlayıp <code>\`\`\`</code> ile biten bloğa yazdığınız HTML, CSS ve JavaScript'tir. Güvenli bir çerçevede, yazının içinde çalışır.</li></ul></details>
    </div>
  </div>
  <div class="prev"><div class="ph">ÖNİZLEME</div><div class="pin" id="pv"></div></div></div>`);

  const ta=$('body-in');
  const read=()=>{a.title=$('e-title').value.trim();a.dek=$('e-dek').value.trim();if(isNew)a.slug=slugify($('e-slug').value);a.author=$('e-author').value;a.cat=$('e-cat').value;a.date=$('e-date').value||today();a.featured=$('e-feat').checked;a.body=ta.value};
  let pt;const preview=()=>{clearTimeout(pt);pt=setTimeout(()=>{if(!$('pv')||$('body-in')!==ta)return;read();
    const eng=engineLabel(a.body),wc=wordCount(a.body);
    $('e-wc').textContent=`${wc} / ${WORD_LIMIT} kelime`+(wc>WORD_LIMIT?` · ${wc-WORD_LIMIT} kelime fazla`:'');$('e-wc').classList.toggle('over',wc>WORD_LIMIT);
    $('pv').innerHTML=`<div class="acov"><div class="cov">${coverArt(a.cover)}</div></div><header class="ahead"><p class="kick2"><a>${esc(a.cat)}</a><span>${trDate(a.date)}</span><span>${readMinutes(a.body)} dk okuma</span></p><h1>${esc(a.title||'Başlıksız yazı')}</h1><p class="dek">${esc(a.dek)}</p><div class="by">${av(a.author)}<div><b>${esc(au(a.author).name)}</b><small>${esc(au(a.author).role)}</small></div></div></header>
    <div class="body">${render(a.body,{img:src})}</div>`;
    $('pv').querySelectorAll('.engine[data-engine]').forEach(el=>{const f=ENGINES[el.dataset.engine];if(f)f(el);else el.textContent='Bilinmeyen motor: '+el.dataset.engine});
  },250)};
  const showCov=()=>{$('e-cov').innerHTML=coverArt(a.cover);$('e-rm').hidden=!a.cover};
  const touch=()=>{dirty=true;preview()};
  let slugTouched=!isNew;
  $('e-title').oninput=()=>{if(!slugTouched)$('e-slug').value=slugify($('e-title').value);touch()};
  $('e-slug').oninput=()=>{slugTouched=true;touch()};
  ['e-dek','e-author','e-cat','e-date','e-feat','body-in'].forEach(id=>$(id).addEventListener('input',touch));
  $('e-up').onclick=()=>pickImage(p=>{a.cover=p;showCov();touch()},2000);
  $('e-rm').onclick=()=>{a.cover='';showCov();touch()};
  const insert=(text,selFrom,selTo)=>{const s=ta.selectionStart,e=ta.selectionEnd;ta.setRangeText(text,s,e,'end');if(selFrom!=null)ta.setSelectionRange(s+selFrom,s+selTo);ta.focus();touch()};
  const block=text=>{const s=ta.selectionStart,pre=ta.value.slice(0,s);const lead=!pre||pre.endsWith('\n\n')?'':pre.endsWith('\n')?'\n':'\n\n';ta.setSelectionRange(s,s);insert(lead+text+'\n\n')};
  root.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{const [l,r,ph]=b.dataset.w.split('|');const sel=ta.value.slice(ta.selectionStart,ta.selectionEnd)||ph;insert(l+sel+r,l.length,l.length+sel.length)});
  root.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{const s=ta.selectionStart,ls=ta.value.lastIndexOf('\n',s-1)+1;ta.setSelectionRange(ls,ls);insert(b.dataset.l);ta.setSelectionRange(s+b.dataset.l.length,s+b.dataset.l.length)});
  $('e-eng').onchange=e=>{const v=e.target.value;e.target.value='';if(v)block(v==='ozel'?TEMPLATE:`[[motor:${v}]]`)};

  const save=async status=>{
    read();
    if(!a.title){toast('Lütfen bir başlık girin.',true);$('e-title').focus();return}
    if(!a.slug){toast('Lütfen yazının adresini girin.',true);$('e-slug').focus();return}
    if(!site.authors[a.author]){toast('Lütfen önce Yazarlar bölümünden bir yazar ekleyin.',true);return}
    if(status==='published'){
      const wc=wordCount(a.body);
      if(!a.body.trim()){toast('Boş bir yazı yayımlanamaz.',true);return}
      if(wc>WORD_LIMIT){toast(`1011 kuralı: yazı en fazla ${WORD_LIMIT} kelime olabilir. Şu an ${wc} kelime, ${wc-WORD_LIMIT} kelime kısaltın.`,true);return}
      if(hasHeading(a.body)){toast('1011 kuralı: yazıda tek başlık olur. Lütfen "#" ile başlayan ara başlık satırlarını kaldırın.',true);return}
      if(hasInlineImage(a.body)){toast('1011 kuralı: yazıda tek görsel olur. Lütfen yazının içindeki görselleri kaldırın.',true);return}
      if(!a.cover){toast('1011 kuralı: yayımlamak için bir görsel yükleyin.',true);return}
    }
    const {body,...rest}=a;const metaNew={...rest,status,minutes:readMinutes(body),engine:engineLabel(body)};
    const ok=await run(status==='published'?'Yayımlanıyor…':'Kaydediliyor…',()=>commit(`${status==='published'?'Yayımlandı':'Taslak'}: ${a.title}`,(s,ix)=>{
      const i=ix.articles.findIndex(x=>x.slug===a.slug);
      if(isNew&&!ed.saved&&i>=0)throw new Error('Bu adreste başka bir yazı var. Lütfen yazının adresini değiştirin.');
      if(i>=0)ix.articles[i]=metaNew;else ix.articles.unshift(metaNew);
      return {files:{[`content/yazilar/${a.slug}.json`]:J({...metaNew,body})}};
    }),status==='published'?'Yayımlandı. Site bir iki dakika içinde güncellenir.':'Taslak kaydedildi.');
    if(!ok)return;
    dirty=false;ed.saved=true;
    if(status==='published')location.hash='#yazilar';else if(location.hash!=='#yaz/'+a.slug)location.hash='#yaz/'+a.slug;else viewEdit(a.slug);
  };
  $('sd').onclick=()=>save('draft');$('sp').onclick=()=>save('published');
  showCov();preview();
}

/* ---------- yazarlar ---------- */
function viewAuthors(){
  frame('yazarlar',`<div class="ah"><div><h1>Yazarlar</h1><p>Sitede yazısı görünen kişiler.</p></div><button class="btn acc" id="na">+ Yeni yazar</button></div>
  <div class="acards">${Object.entries(site.authors).map(([k,u])=>`<div class="acard">${av(k)}<b>${esc(u.name)}</b><span>${esc(u.role)}</span><span>${index.articles.filter(a=>a.author===k).length} yazı</span><div class="acts"><button class="btn ghost sm" data-ea="${esc(k)}">Düzenle</button><button class="btn danger sm" data-da="${esc(k)}">Sil</button></div></div>`).join('')||'<div class="empty">Henüz yazar yok.</div>'}</div>
  <dialog id="dlg"></dialog>`);
  const open=key=>{
    const u={name:'',role:'',bio:'',color:'#1a2ad1',photo:'',...(key?site.authors[key]:{})};
    const d=$('dlg');
    d.innerHTML=`<form class="din" id="af"><h2>${key?'Yazarı düzenle':'Yeni yazar'}</h2>
      <label class="fld">Ad soyad<input id="a-name" value="${esc(u.name)}" required></label>
      <label class="fld">Unvan<small>Örneğin: Gıda mühendisliği öğrencisi</small><input id="a-role" value="${esc(u.role)}"></label>
      <label class="fld">Kısa biyografi<textarea id="a-bio" style="min-height:90px">${esc(u.bio)}</textarea></label>
      <div class="fld">Fotoğraf<div class="covpick"><span id="a-ph"></span><button class="btn ghost sm" type="button" id="a-up">Fotoğraf yükle</button><button class="btn ghost sm" type="button" id="a-rm">Kaldır</button><label class="hint" style="display:flex;align-items:center;gap:8px">Fotoğraf yoksa renk<input type="color" id="a-color" value="${esc(u.color)}" style="width:44px;min-height:36px;padding:2px"></label></div></div>
      <div class="savebar"><button class="btn ghost" type="button" id="a-x">Vazgeç</button><button class="btn acc" type="submit">Kaydet</button></div></form>`;
    const ph=()=>{$('a-ph').innerHTML=u.photo?`<img class="av" style="width:56px;height:56px" src="${esc(src(u.photo))}" alt="">`:`<span class="av" style="width:56px;height:56px;background:${esc($('a-color').value)}"></span>`;$('a-rm').hidden=!u.photo};
    ph();$('a-color').oninput=ph;
    $('a-up').onclick=()=>pickImage(p=>{u.photo=p;ph()},400,true);
    $('a-rm').onclick=()=>{u.photo='';ph()};
    $('a-x').onclick=()=>d.close();
    $('af').onsubmit=async e=>{e.preventDefault();
      const nu={name:$('a-name').value.trim(),role:$('a-role').value.trim(),color:$('a-color').value,bio:$('a-bio').value.trim(),photo:u.photo};
      if(!nu.name)return;
      d.close();
      await run('Kaydediliyor…',()=>commit(`Yazar: ${nu.name}`,s=>{let k=key;if(!k){const b=slugify(nu.name)||'yazar';k=b;for(let n=2;s.authors[k];n++)k=`${b}-${n}`}s.authors[k]=nu}),LIVE);
      viewAuthors()};
    d.showModal();
  };
  $('na').onclick=()=>open(null);
  root.querySelectorAll('[data-ea]').forEach(b=>b.onclick=()=>open(b.dataset.ea));
  root.querySelectorAll('[data-da]').forEach(b=>b.onclick=async()=>{const k=b.dataset.da,u=site.authors[k];
    if(index.articles.some(a=>a.author===k)){toast('Bu yazarın yazıları var. Önce yazıları silin ya da başka bir yazara aktarın.',true);return}
    if(!confirm(`${u.name} silinsin mi?`))return;
    await run('Siliniyor…',()=>commit(`Yazar silindi: ${u.name}`,s=>{delete s.authors[k]}),'Yazar silindi.');viewAuthors()});
}

/* ---------- ayarlar ---------- */
function viewSettings(){
  frame('ayarlar',`<div class="ah"><div><h1>Ayarlar</h1><p>Sitenin genel bilgileri.</p></div></div>
  <form class="panel" id="sf" style="max-width:720px;display:block;padding:clamp(16px,2.4vw,28px);background:var(--card);border:1px solid var(--line)">
    <label class="fld">Site tanıtım cümlesi<small>Alt bilgide, arama sonuçlarında ve paylaşım önizlemelerinde görünür.</small><textarea id="s-tag" style="min-height:80px">${esc(site.tagline)}</textarea></label>
    <label class="fld">Site adresi<small>Sitenin yayında olduğu tam adres. Özel bir alan adına geçerseniz burayı güncelleyin.</small><input id="s-url" type="url" value="${esc(site.url)}" required></label>
    <label class="fld">Başvuru e-postası<small>"Yazar ol" başvurularının gönderileceği adres. Sitede herkese açık olur. Boş bırakırsanız "Yazar ol" bölümü gizlenir.</small><input id="s-mail" type="email" value="${esc(site.contactEmail)}" placeholder="ornek@alanadi.com"></label>
    <label class="fld">Kategoriler<small>Her satıra bir kategori. Bir kategorinin adını değiştirirseniz o kategorideki yazıları da tek tek güncellemeniz gerekir.</small><textarea id="s-cats" style="min-height:140px">${esc(site.categories.join('\n'))}</textarea></label>
    <div class="savebar"><button class="btn acc" type="submit">Kaydet</button></div>
  </form>`);
  $('sf').addEventListener('input',()=>dirty=true);
  $('sf').onsubmit=async e=>{e.preventDefault();
    const v={tagline:$('s-tag').value.trim(),url:$('s-url').value.trim().replace(/\/*$/,'/'),contactEmail:$('s-mail').value.trim(),categories:[...new Set($('s-cats').value.split('\n').map(x=>x.trim()).filter(Boolean))]};
    if(!v.categories.length){toast('En az bir kategori olmalı.',true);return}
    if(await run('Kaydediliyor…',()=>commit('Site ayarları güncellendi',s=>{Object.assign(s,v)}),LIVE)){dirty=false;viewSettings()}};
}

/* ---------- yönlendirme ---------- */
let lastHash=location.hash;
async function route(){
  if(!token)return viewLogin();
  if(!site){busy('Yükleniyor…');const m=await enter();busy('');if(m){token='';return viewLogin(m)}}
  const h=decodeURIComponent(location.hash.slice(1));
  if(h==='yeni')return viewEdit(null);
  if(h.startsWith('yaz/'))return viewEdit(h.slice(4));
  if(h==='yazarlar')return viewAuthors();
  if(h==='ayarlar')return viewSettings();
  viewList();
}
addEventListener('hashchange',()=>{
  if(dirty&&!confirm('Kaydedilmemiş değişiklikler var. Sayfadan ayrılmak istiyor musunuz?')){history.replaceState(null,'',lastHash||'#');return}
  dirty=false;lastHash=location.hash;route();
});
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
addEventListener('message',e=>{if(e.data&&e.data.dokH)for(const f of document.querySelectorAll('.engine iframe'))if(f.contentWindow===e.source)f.style.height=Math.min(Math.max(e.data.dokH,60),3000)+'px'});
route();
