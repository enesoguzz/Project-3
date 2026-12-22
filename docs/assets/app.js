import {render,esc,trDate} from './md.js';
import {COVERS} from './covers.js';
import {ENGINES} from './engines.js';

const $=id=>document.getElementById(id);
const meta=n=>document.querySelector(`meta[name="${n}"]`)?.content||'';
const qs=new URLSearchParams(location.search);
const kind=meta('dok:kind')||'home';
const slug=meta('dok:slug')||qs.get('yazi')||'';
const isHome=kind==='home'&&!slug;
const H=isHome?'':'./';               // ana sayfadaki bölümlere bağlantı öneki
const json=p=>fetch(p,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(p);return r.json()});

let site,A=[],timer=null,cur=0,paused=false;
let cat=qs.get('kategori')||'Tümü',who=qs.get('yazar')||'',q='';

const ENG=`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 1L3 9h4l-1 6 6-8H8z" fill="currentColor"/></svg>`;
const au=k=>site.authors[k]||{name:site.title,role:'',color:'#1a2ad1',bio:'',photo:''};
const av=k=>{const u=au(k);return u.photo?`<img class="av" src="${esc(u.photo)}" alt="">`:`<span class="av" style="background:${esc(u.color)}">${esc(u.name.split(/\s+/).map(s=>s[0]).slice(0,2).join(''))}</span>`};
const fallback=a=>{const h=[...a.slug].reduce((s,c)=>(s*31+c.charCodeAt(0))>>>0,7),hue=h%360;
  return `<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="800" height="500" fill="hsl(${hue} 42% 20%)"/><rect x="${360+h%240}" y="0" width="440" height="500" fill="hsl(${(hue+24)%360} 52% 30%)"/><rect x="${300+h%200}" y="${120+h%160}" width="220" height="220" fill="hsl(${(hue+48)%360} 62% 46%)"/><rect x="60" y="360" width="${180+h%220}" height="10" fill="#fff" opacity=".9"/><rect x="60" y="388" width="${100+h%160}" height="10" fill="#fff" opacity=".45"/></svg>`};
const art=(a,eager)=>!a.cover?fallback(a):a.cover.startsWith('builtin:')?(COVERS[a.cover.slice(8)]||fallback(a)):`<img src="${esc(a.cover)}" alt=""${eager?'':' loading="lazy"'}>`;
const cover=(a,badge=true)=>`<div class="cov">${art(a)}${badge&&a.engine?`<span class="eng">${ENG}Etkileşimli</span>`:''}</div>`;
const link=a=>`yazi/${a.slug}/`;
const card=a=>`<a class="card" href="${link(a)}">${cover(a)}<span class="tag">${esc(a.cat)}</span><h3>${esc(a.title)}</h3><p>${esc(a.dek)}</p><div class="meta">${av(a.author)}<b>${esc(au(a.author).name)}</b><span>· ${a.minutes} dk okuma</span></div></a>`;
const sampleNote=()=>A.some(a=>a.sample)?'Örnek olarak işaretli yazılar tasarımı göstermek için hazırlanmıştır.':'';

function chrome(){
  const write=!!site.contactEmail;
  $('side').innerHTML=`<div class="shead"><span>Menü</span><button class="mb" id="mc2" aria-label="Menüyü kapat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2"/></svg></button></div>
  <a href="${H}#kesfet">Keşfet</a><a href="${H}#son">Son yazılar</a>${A.some(a=>a.engine)?`<a href="${H}#motorlar">Etkileşimli yazılar</a>`:''}<a href="${H}#yazarlar">Yazarlar</a>${write?`<a href="${H}#yazar-ol">Yazar ol</a>`:''}
  <div class="sfoot"><b>Kategoriler</b><div>${site.categories.map(c=>`<a class="sc2" href="./?kategori=${encodeURIComponent(c)}#son" data-c="${esc(c)}">${esc(c)}</a>`).join('')}</div></div>`;
  $('foot').innerHTML=`<div class="wrap">
  <div><a class="logo" href="./" style="padding:0;color:var(--ink)">${document.querySelector('nav .logo svg').outerHTML}DOKTRİNOLOJİ</a><p style="margin-top:12px">${esc(site.tagline)}</p></div>
  <div><h4>Keşfet</h4><a href="${H}#son">Son yazılar</a>${A.some(a=>a.engine)?`<a href="${H}#motorlar">Etkileşimli yazılar</a>`:''}<a href="${H}#yazarlar">Yazarlar</a></div>
  <div><h4>Kategoriler</h4>${site.categories.slice(0,5).map(c=>`<a href="./?kategori=${encodeURIComponent(c)}#son">${esc(c)}</a>`).join('')}</div>
  <div><h4>Platform</h4>${write?`<a href="${H}#yazar-ol">Yazar ol</a>`:''}<a href="feed.xml">RSS</a></div>
  <div class="copy"><span>© ${new Date().getFullYear()} ${esc(site.title)}</span><span>${sampleNote()}</span></div></div>`;
  const side=$('side'),scrim=$('scrim');
  const menu=o=>{side.classList.toggle('open',o);side.setAttribute('aria-hidden',!o);scrim.hidden=!o;$('mb').setAttribute('aria-expanded',o);document.body.style.overflow=o?'hidden':'';if(o)$('mc2').focus()};
  $('mb').onclick=()=>menu(true);$('mc2').onclick=()=>menu(false);scrim.onclick=()=>menu(false);
  side.querySelectorAll('a').forEach(a=>a.addEventListener('click',e=>{menu(false);
    if(isHome&&a.dataset.c){e.preventDefault();setCat(a.dataset.c);$('son').scrollIntoView()}}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
  if(isHome)document.querySelector('nav .logo').addEventListener('click',e=>{e.preventDefault();scrollTo({top:0,behavior:'smooth'})});
  addEventListener('scroll',()=>{const b=$('body');if(!b){$('prog').style.width=0;return}const r=b.getBoundingClientRect();const p=Math.min(1,Math.max(0,-r.top/(r.height-innerHeight*.6)));$('prog').style.width=p*100+'%'},{passive:true});
  addEventListener('message',e=>{if(e.data&&e.data.dokH)for(const f of document.querySelectorAll('.engine iframe'))if(f.contentWindow===e.source)f.style.height=Math.min(Math.max(e.data.dokH,60),3000)+'px'});
}

function setCat(c){cat=c;who='';document.querySelectorAll('.chip[data-c]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.c===cat));list()}
function list(){
  const f=A.filter(a=>(cat==='Tümü'||a.cat===cat)&&(!who||a.author===who)&&(a.title+' '+a.dek+' '+au(a.author).name).toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  const g=$('grid');if(!g)return;
  g.innerHTML=f.length?f.map(card).join(''):`<div class="empty">${A.length?'Bu aramaya uyan yazı bulunamadı.':'Henüz yayımlanmış yazı yok.'}</div>`;
  $('who').innerHTML=who&&site.authors[who]?`${esc(au(who).name)} yazıları gösteriliyor · <button class="chip" id="clr" style="min-height:32px">Temizle</button>`:'';
  if($('clr'))$('clr').onclick=()=>{who='';list()};
}

function home(){
  const feat=A.filter(a=>a.featured),SL=(feat.length?feat:A).slice(0,5),engs=A.filter(a=>a.engine).slice(0,4),write=!!site.contactEmail;
  const cats=['Tümü',...site.categories];if(!cats.includes(cat))cat='Tümü';
  $('app').innerHTML=`
${SL.length?`<section class="hero" id="kesfet" aria-roledescription="carousel" aria-label="Öne çıkan yazılar">
  ${SL.map((a,i)=>`<a class="sl${i===0?' on':''}" href="${link(a)}" aria-hidden="${i!==0}" tabindex="${i===0?0:-1}"><div class="bgc">${art(a,i===0)}</div><div class="shade"></div><div class="sc"><span class="kick">${esc(a.cat)}${a.engine?' · Etkileşimli':''}</span><h1>${esc(a.title)}</h1><p>${esc(a.dek)}</p><span class="sby">${esc(au(a.author).name)} · ${a.minutes} dk okuma</span><span class="cta">Yazıyı oku →</span></div></a>`).join('')}
  ${SL.length>1?`<div class="hctl"><div class="hbars" style="grid-template-columns:repeat(${SL.length},minmax(0,1fr))">${SL.map((a,i)=>`<button class="hb" data-i="${i}" aria-label="${i+1}. slayt"><i></i></button>`).join('')}</div><button class="hp" id="hp" aria-label="Duraklat">❚❚</button></div>`:''}
</section>`:`<section class="band" id="kesfet"><div class="wrap"><h1 style="font-size:clamp(36px,5.6vw,72px)">${esc(site.title)}</h1><p style="margin-top:16px;font-size:19px;color:var(--mute);max-width:52ch">${esc(site.tagline)}</p></div></section>`}
<section class="band" id="son"><div class="wrap">
  <div class="sh"><h2>Son yazılar</h2><p>Genç düşünürlerin fikirleri; yazı, görsel ve etkileşimli motorlarla.</p></div>
  <div class="bar"><div class="chips" role="group" aria-label="Kategoriler">${cats.map(c=>`<button class="chip" data-c="${esc(c)}" aria-pressed="${c===cat}">${esc(c)}</button>`).join('')}</div>
  <label class="search"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="9" r="6"/><path d="M14 14l4 4"/></svg><input id="q" type="search" placeholder="Yazı veya yazar ara" aria-label="Yazı veya yazar ara" value=""></label></div>
  <p class="meta" id="who" style="margin:-8px 0 18px"></p>
  <div class="grid" id="grid"></div>
</div></section>
${engs.length?`<section class="band dark" id="motorlar"><div class="wrap engs">
  <div><h2>Okumakla kalmayın, deneyin</h2><p style="margin-top:16px">Doktrinoloji'de bir yazı, içine gömülü etkileşimli bir motorla gelebilir. Okur fikri yalnızca okumaz, değişkenleri değiştirip sonucunu kendi gözüyle görür.</p>
  <div class="steps"><div><i>1</i><p><b>Yazını yaz</b><span>Metni, görselleri ve alıntıları düzenle.</span></p></div><div><i>2</i><p><b>Motorunu ekle</b><span>Simülasyon, hesaplayıcı ya da görselleştirme.</span></p></div><div><i>3</i><p><b>Okurla buluş</b><span>Yazın, denenebilen bir argümana dönüşsün.</span></p></div></div></div>
  <div class="etiles">${engs.map(a=>`<a class="etile" href="${link(a)}">${cover(a,false)}<div class="t"><b>${esc(a.engine)}</b><span>${esc(a.title)}</span></div></a>`).join('')}</div>
</div></section>`:''}
<section class="band" id="yazarlar"><div class="wrap">
  <h2>Yazarlar</h2>
  <p style="color:var(--mute);margin-top:12px;max-width:56ch">Her doktrinin arkasında bir isim var. Bir yazara tıklayın, yalnızca onun yazılarını görün.</p>
  <div class="auths">${Object.entries(site.authors).map(([k,u])=>`<button class="auth" data-a="${esc(k)}">${av(k)}<b>${esc(u.name)}</b><span>${esc(u.role)}</span><em>${A.filter(a=>a.author===k).length} yazı</em></button>`).join('')}</div>
</div></section>
${write?`<section class="band write" id="yazar-ol"><div class="wrap wgrid">
  <div><h2>Doktrinini dünyaya duyur</h2><p style="margin-top:16px;font-size:17px;max-width:50ch">Genç bir fikrin, düşünülmüş bir argümanın ya da yeni bir yaklaşımın varsa, burada yayımlanabilir. Editörlerimiz ilk taslağında sana eşlik eder.</p>
  <ul>${['1011 kuralı: en fazla 1000 kelime, 1 başlık, 1 görsel','Ücretsiz yayın ve kalıcı bağlantı','Editör desteğiyle taslaktan yayına','Yazına etkileşimli motor ekleme imkânı'].map(t=>`<li><svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="10" stroke-width="1.6"/><path d="M6.5 11.5l3 3 6-6.5"/></svg>${t}</li>`).join('')}</ul></div>
  <form id="f" novalidate>
    <label>Ad soyad<input id="fn" required autocomplete="name"></label>
    <label>Kategori<select id="fc">${site.categories.map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>
    <label>Doktrininin başlığı<input id="ft" required placeholder="Örneğin: Gıda güvenliği her mutfağın meselesidir"></label>
    <label>Kısa özet<textarea id="fs" placeholder="Fikrini birkaç cümleyle anlat"></textarea></label>
    <button class="btn acc" type="submit">Başvuruyu e-postayla gönder</button>
    <div id="fok" aria-live="polite"></div>
  </form>
</div></section>`:''}`;
  document.querySelectorAll('.chip[data-c]').forEach(b=>b.onclick=()=>setCat(b.dataset.c));
  $('q').oninput=e=>{q=e.target.value;list()};
  document.querySelectorAll('.auth').forEach(b=>b.onclick=()=>{setCat('Tümü');who=b.dataset.a;list();$('son').scrollIntoView({behavior:'smooth',block:'start'})});
  if($('f'))$('f').onsubmit=e=>{e.preventDefault();
    if(!($('fn').value.trim()&&$('ft').value.trim())){$('fok').innerHTML='<div class="warn">Lütfen adınızı ve doktrininizin başlığını girin.</div>';return}
    const body=`Ad soyad: ${$('fn').value.trim()}\nKategori: ${$('fc').value}\nBaşlık: ${$('ft').value.trim()}\n\n${$('fs').value.trim()}`;
    location.href=`mailto:${site.contactEmail}?subject=${encodeURIComponent('Yazar başvurusu: '+$('ft').value.trim())}&body=${encodeURIComponent(body)}`;
    $('fok').innerHTML='<div class="ok">E-posta uygulamanız başvurunuzla birlikte açıldı. Göndermeniz yeterli.</div>'};
  list();
  const sl=[...document.querySelectorAll('.sl')],hb=[...document.querySelectorAll('.hb')];
  if(sl.length>1){
    const go=i=>{cur=(i+sl.length)%sl.length;sl.forEach((e,k)=>{e.classList.toggle('on',k===cur);e.setAttribute('aria-hidden',k!==cur);e.tabIndex=k===cur?0:-1});hb.forEach((b,k)=>{b.classList.toggle('on',k===cur);b.classList.toggle('done',k<cur)})};
    const tick=()=>{clearInterval(timer);if(!paused)timer=setInterval(()=>go(cur+1),6500)};
    hb.forEach(b=>b.onclick=()=>{go(+b.dataset.i);tick()});
    $('hp').onclick=()=>{paused=!paused;$('kesfet').classList.toggle('paused',paused);$('hp').textContent=paused?'▶':'❚❚';$('hp').setAttribute('aria-label',paused?'Oynat':'Duraklat');tick()};
    go(0);tick();
  }
  const t=location.hash.length>1&&document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if(t)t.scrollIntoView();
  else if(who||cat!=='Tümü')$('son').scrollIntoView();
}

function missing(){
  $('app').innerHTML=`<section class="band"><div class="wrap"><span class="tag">404</span><h1 style="font-size:clamp(36px,5.4vw,64px);margin:14px 0 16px">Sayfa bulunamadı</h1><p style="color:var(--mute);font-size:18px;max-width:50ch">Aradığınız yazı kaldırılmış ya da adresi değişmiş olabilir.</p><p style="margin-top:24px"><a class="btn acc" href="./">Ana sayfaya dön</a></p>
  ${A.length?`<section class="related"><h2>Son yazılar</h2><div class="grid" style="margin-top:24px">${A.slice(0,3).map(card).join('')}</div></section>`:''}</div></section>`;
}

async function article(){
  const m=A.find(x=>x.slug===slug);if(!m)return missing();
  let a;try{a=await json(`content/yazilar/${slug}.json`)}catch(e){return missing()}
  a={...a,...m};
  const u=au(a.author),rel=A.filter(x=>x!==m&&(x.cat===a.cat||x.author===a.author)).concat(A.filter(x=>x!==m)).filter((x,i,s)=>s.indexOf(x)===i).slice(0,3);
  document.title=`${a.title} · ${site.title}`;
  $('app').innerHTML=`<article class="band art">
  <a class="back" href="./#son">← Tüm yazılar</a>
  <header class="ahead"><span class="tag">${esc(a.cat)}${a.engine?` · <span class="eng" style="margin-left:4px">${ENG}${esc(a.engine)}</span>`:''}</span><h1>${esc(a.title)}</h1><p class="dek">${esc(a.dek)}</p>
  <div class="by">${av(a.author)}<div><b>${esc(u.name)}</b><small>${trDate(a.date)} · ${a.minutes} dk okuma</small></div></div></header>
  <div class="acov">${cover(a,false)}</div>
  <div class="body" id="body">${render(a.body)}</div>
  <div class="abox">${av(a.author)}<div><small style="color:var(--mute);font-size:13px">Yazar</small><b>${esc(u.name)}</b><p>${esc(u.bio)}</p></div></div>
  <div class="share"><button class="btn ghost" id="cp">Bağlantıyı kopyala</button>${navigator.share?'<button class="btn ghost" id="sh">Paylaş</button>':''}${site.contactEmail?'<a class="btn" href="./#yazar-ol">Sen de yaz</a>':''}</div>
  ${rel.length?`<section class="related"><h2>Okumaya devam et</h2><div class="grid" style="margin-top:24px">${rel.map(card).join('')}</div></section>`:''}
  </article>`;
  const url=document.querySelector('link[rel=canonical]')?.href||location.href;
  $('cp').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('cp').textContent='Kopyalandı'}catch(e){$('cp').textContent='Kopyalanamadı'}};
  if($('sh'))$('sh').onclick=()=>navigator.share({title:a.title,text:a.dek,url}).catch(()=>{});
  document.querySelectorAll('.engine[data-engine]').forEach(el=>{const f=ENGINES[el.dataset.engine];if(f)f(el);else el.remove()});
}

(async()=>{
  // Eski "#yazi-adi" bağlantıları yeni adreslere yönlensin
  try{
    const [s,ix]=await Promise.all([json('content/site.json'),json('content/index.json')]);
    site=s;A=ix.articles.filter(a=>a.status==='published').sort((a,b)=>b.date.localeCompare(a.date));
  }catch(e){$('app').innerHTML='<div class="band"><div class="wrap"><div class="warn">İçerik yüklenemedi. Lütfen sayfayı yenileyin.</div></div></div>';return}
  const old=isHome&&A.find(a=>a.slug===location.hash.slice(1));
  if(old){location.replace(link(old));return}
  chrome();
  if(kind==='404')missing();else if(slug)await article();else home();
})();
