// Doktrinoloji panelleri. /admin/ yönetim paneli, /uye/ üyelik ve yazı ekranlarıdır; ikisi de bu dosyayı kullanır.
// Buradaki görünürlük kuralları yalnızca kolaylık içindir. Asıl yetki kuralları veritabanındadır (supabase/migrations).
import {render,esc,engineLabel,readMinutes,trDate,ENGINE_NAMES,WORD_LIMIT,wordCount,hasHeading,hasInlineImage} from './md.js?v=9';
import {COVERS} from './covers.js?v=9';
import {ENGINES} from './engines.js?v=9';
import {DB} from './db.config.js?v=9';

const $=id=>document.getElementById(id);
const root=$('root');
const ADMIN=document.body.dataset.panel==='admin';
const sb=DB.url?window.supabase.createClient(DB.url,DB.key,{auth:{detectSessionInUrl:false}}):null;
let me=null,site=null,authors={},articles=[],members=[],dirty=false,ed=null,filter='';

/* ---------- yardımcılar ---------- */
function toast(msg,err){const d=document.createElement('div');if(err)d.className='err';d.textContent=msg;$('toast').append(d);setTimeout(()=>d.remove(),err?9000:5000)}
function busy(text){document.querySelector('.busy')?.remove();if(text){const d=document.createElement('div');d.className='busy';d.textContent=text;document.body.append(d)}}
const slugify=s=>String(s).toLocaleLowerCase('tr').replace(/[çğıöşü]/g,c=>({ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u'}[c])).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70).replace(/-+$/,'');
const day=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const localDate=ts=>trDate(day(new Date(ts)));
const src=p=>!p?'':/^(https?:|data:|blob:|\/)/.test(p)?p:'../'+p;
const initials=n=>esc(String(n).split(/\s+/).map(s=>s[0]).slice(0,2).join(''));
const au=k=>authors[k]||{name:'(yazar yok)',role:'',color:'#5f6068',bio:'',photo:''};
const avatar=u=>u.photo?`<img class="av" src="${esc(src(u.photo))}" alt="">`:`<span class="av" style="background:${esc(u.color||'#1a2ad1')}">${initials(u.name)}</span>`;
const coverArt=c=>!c?'<svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice"><rect width="800" height="500" fill="#20232d"/><rect x="60" y="360" width="300" height="10" fill="#fff" opacity=".9"/><rect x="60" y="388" width="180" height="10" fill="#fff" opacity=".45"/></svg>':c.startsWith('builtin:')?(COVERS[c.slice(8)]||''):`<img src="${esc(src(c))}" alt="">`;
const STATUS={draft:'Taslak',submitted:'Onay bekliyor',returned:'Düzeltme istendi',published:'Yayında'};
const MSTATUS={pending:'Bekliyor',approved:'Onaylı',rejected:'Reddedildi',suspended:'Askıda'};
const pill=(s,names)=>`<span class="st ${s}">${names[s]}</span>`;

function friendly(e){
  const c=e.code||'',m=e.message||'';
  if(c==='invalid_credentials')return 'E-posta ya da şifre hatalı.';
  if(c==='user_already_exists'||c==='email_exists')return 'Bu e-posta ile daha önce üyelik oluşturulmuş. Giriş yapmayı deneyin.';
  if(c==='weak_password')return 'Bu şifre çok zayıf. Daha uzun ve tahmin edilmesi zor bir şifre seçin.';
  if(c==='same_password')return 'Yeni şifre eskisiyle aynı olamaz.';
  if(c==='email_address_invalid'||c==='validation_failed')return 'Lütfen geçerli bir e-posta adresi girin.';
  if(/rate_limit/.test(c))return 'Kısa sürede çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.';
  if(c==='email_not_confirmed')return 'E-posta adresi henüz doğrulanmamış.';
  if(c==='23505')return 'Bu adreste başka bir yazı var. Lütfen yazının adresini değiştirin.';
  if(c==='42501'&&!/yönetici/.test(m))return 'Bu işlem için yetkiniz yok.';
  if(c==='23514')return 'Alanlardan biri izin verilenden uzun ya da eksik.';
  if(/fetch|network/i.test(m))return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return m||'Beklenmeyen bir hata oluştu.';
}
// Supabase yanıtını açar, hatayı fırlatır
const ok=async q=>{const {data,error}=await q;if(error)throw error;return data};
async function run(text,fn,okMsg){
  busy(text);
  try{await fn();if(okMsg)toast(okMsg);return true}
  catch(e){console.error(e);toast(friendly(e),true);return false}
  finally{busy('')}
}
// Onay penceresi. field verilirse girilen metni, verilmezse true döndürür; vazgeçilirse null.
function ask({title,text='',yes,danger=false,field=null}){
  const d=$('dlg');
  d.innerHTML=`<form class="din" method="dialog"><h2>${esc(title)}</h2>${text?`<p class="dt">${esc(text)}</p>`:''}
    ${field?`<label class="fld">${esc(field)}<textarea id="ask-f" maxlength="1000"></textarea></label>`:''}
    <div class="savebar"><button class="btn ghost" value="">Vazgeç</button><button class="btn ${danger?'red':'acc'}" value="ok">${esc(yes)}</button></div></form>`;
  // "close" olayı gecikmeli gelir ve art arda açılan pencerelerde karışır; bu yüzden düğme ve Esc doğrudan dinlenir.
  return new Promise(r=>{
    const f=d.querySelector('form'),end=v=>{d.oncancel=null;d.close();r(v)};
    f.onsubmit=e=>{e.preventDefault();end(e.submitter?.value==='ok'?(field?$('ask-f').value.trim():true):null)};
    d.oncancel=e=>{e.preventDefault();end(null)};
    d.showModal();(field?$('ask-f'):f.querySelector('[value=ok]')).focus()});
}

/* ---------- veri ---------- */
async function loadMe(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session){me=null;return}
  const p=await ok(sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle());
  if(!p){await sb.auth.signOut({scope:'local'});me=null;return}
  const a=await ok(sb.from('authors').select('id').eq('user_id',p.id).maybeSingle());
  me={...p,author:a?a.id:null,admin:p.role==='admin'&&p.status==='approved'};
}
const LIST='id,slug,title,cat,author,date,status,featured,sample,review_note,updated_at';
async function loadAll(){
  let q=sb.from('articles').select(LIST).order('updated_at',{ascending:false});
  if(!ADMIN)q=q.eq('author',me.author);
  const [s,aa,ar,mm]=await Promise.all([ok(sb.from('settings').select('*').single()),ok(sb.from('authors').select('*').order('name')),ok(q),ADMIN?ok(sb.from('profiles').select('*').order('created_at',{ascending:false})):[]]);
  site=s;authors=Object.fromEntries(aa.map(a=>[a.id,a]));articles=ar;members=mm;
}

/* ---------- görseller ---------- */
async function shrink(file,max,square){
  let bmp;try{bmp=await createImageBitmap(file)}catch(e){throw new Error('Bu görsel açılamadı. JPG, PNG ya da WebP kullanın.')}
  let w=bmp.width,h=bmp.height,sx=0,sy=0,sw=w,sh=h;
  if(square){const s=Math.min(w,h);sx=(w-s)/2;sy=(h-s)/2;sw=sh=s;w=h=Math.min(s,max)}
  else{const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k)}
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bmp,sx,sy,sw,sh,0,0,w,h);
  return new Promise(r=>c.toBlob(r,'image/jpeg',.86));
}
const picked={};   // seçilen ama henüz yüklenmemiş görseller: blob adresi -> dosya
function pickImage(cb,max,square){
  const i=document.createElement('input');i.type='file';i.accept='image/jpeg,image/png,image/webp,image/gif';
  i.onchange=async()=>{const f=i.files[0];if(!f)return;
    try{if(f.size>20e6)throw new Error('Görsel 20 MB\'tan büyük olamaz.');const b=await shrink(f,max,square),u=URL.createObjectURL(b);picked[u]=b;cb(u)}catch(e){toast(e.message,true)}};
  i.click();
}
// Seçilen görseli depoya yükler ve kalıcı adresini döndürür
async function upload(u){
  if(!picked[u])return u;
  const path=`${me.id}/${crypto.randomUUID()}.jpg`;
  await ok(sb.storage.from('media').upload(path,picked[u],{contentType:'image/jpeg',cacheControl:'31536000'}));
  delete picked[u];
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}

/* ---------- giriş ve üyelik ---------- */
const LOGO=`<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="#1a2ad1"/><path d="M9 8h6.5a8 8 0 0 1 0 16H9z" fill="none" stroke="#fff" stroke-width="3"/><rect x="13" y="13.5" width="5" height="5" fill="#fff"/></svg>`;
const DOOR_ART='<svg viewBox="0 0 680 860" preserveAspectRatio="xMidYMid slice"><rect width="680" height="860" fill="#0b0d12"/><path d="M150 170h210a260 260 0 0 1 0 520H150z" fill="none" stroke="#1a2ad1" stroke-width="96"/><rect x="286" y="356" width="148" height="148" fill="#fff"/><path d="M0 170h680M0 690h680M150 0v860M434 0v860" stroke="#fff" stroke-opacity=".09"/></svg>';
function door(html){
  root.innerHTML=`<div class="door"><div class="dart" aria-hidden="true">${DOOR_ART}</div><div class="dmain"><a class="logo" href="../">${LOGO}DOKTRİNOLOJİ</a><div class="dbox">${html}</div><a class="dback" href="../">← Siteye dön</a></div></div>`;
}
const pass=(id,label,ac,min)=>`<label class="fld">${label}<span class="pw"><input id="${id}" type="password" autocomplete="${ac}" required${min?` minlength="${min}"`:''} maxlength="72"><button type="button" data-eye="${id}">Göster</button></span>${min?`<small>En az ${min} karakter</small>`:''}</label>`;
const eyes=()=>document.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{const i=$(b.dataset.eye),s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Gizle':'Göster'});
const fail=e=>{$('ferr').innerHTML=`<div class="warn">${esc(friendly(e))}</div>`};
function viewDoor(tab){
  const up=tab==='uyelik'&&!ADMIN;
  door(`<h1>${ADMIN?'Yönetim paneli':up?'Üyelik oluştur':'Giriş yap'}</h1>
  ${ADMIN?'':`<div class="dtabs"><a href="#giris"${up?'':' aria-current="page"'}>Giriş yap</a><a href="#uyelik"${up?' aria-current="page"':''}>Üyelik oluştur</a></div>`}
  <form id="df">
    ${up?`<label class="fld">Ad soyad<input id="d-name" autocomplete="name" maxlength="80" required></label>`:''}
    <label class="fld">E-posta<input id="d-mail" type="email" autocomplete="email" required></label>
    ${pass('d-pw','Şifre',up?'new-password':'current-password',up?10:0)}
    ${up?`<label class="fld">Unvan <small>İsteğe bağlı</small><input id="d-title" maxlength="120" placeholder="Örneğin: Hukuk öğrencisi"></label>
    <label class="fld">Ne hakkında yazmak istiyorsun?<textarea id="d-why" maxlength="1000" required></textarea></label>
    <input id="d-web" class="hpot" tabindex="-1" autocomplete="off" aria-hidden="true">`:''}
    <div id="ferr" aria-live="polite"></div>
    <button class="btn acc" type="submit">${up?'Üyelik talebi gönder':'Giriş yap'}</button>
  </form>`);
  eyes();
  $('df').onsubmit=async e=>{e.preventDefault();$('ferr').innerHTML='';
    const email=$('d-mail').value.trim(),password=$('d-pw').value;
    busy(up?'Gönderiliyor…':'Giriş yapılıyor…');
    try{
      if(up){
        const full_name=$('d-name').value.trim(),reason=$('d-why').value.trim();
        if(!full_name||!reason)throw new Error('Lütfen adınızı ve ne hakkında yazmak istediğinizi girin.');
        if($('d-web').value)throw new Error('Talep gönderilemedi.');
        const d=await ok(sb.auth.signUp({email,password,options:{data:{full_name,title:$('d-title').value.trim(),reason}}}));
        if(!d.session){door(`<h1>E-postanı doğrula</h1><p class="dt">${esc(email)} adresine bir bağlantı gönderdik. Doğruladıktan sonra giriş yapabilirsin.</p><a class="btn acc" href="#giris">Giriş yap</a>`);return}
      }else await ok(sb.auth.signInWithPassword({email,password}));
      site=null;await loadMe();goto(me&&me.admin&&ADMIN?'#genel':'#yazilar');
    }catch(x){if($('ferr'))fail(x)}finally{busy('')}};
}
function viewWaiting(){
  const s=me.status;
  if(s==='pending')door(`<h1>Talebin alındı</h1><ol class="stepz"><li class="done"><b>Talep gönderildi</b><small>${localDate(me.created_at)}</small></li><li class="now"><b>Yönetici onayı</b><small>Bekleniyor</small></li><li><b>Yazmaya başla</b></li></ol>
    <div class="dbtn"><button class="btn acc" id="chk">Durumu yenile</button><button class="btn ghost" id="out">Çıkış yap</button></div>`);
  else door(`<h1>${s==='rejected'?'Talebin onaylanmadı':'Üyeliğin askıya alındı'}</h1><p class="dt">Yazı yazma erişimin yok. Siteyi okumaya devam edebilirsin.</p><div class="dbtn"><a class="btn acc" href="../">Siteye dön</a><button class="btn ghost" id="out">Çıkış yap</button></div>`);
  if($('chk'))$('chk').onclick=async()=>{await run('Kontrol ediliyor…',loadMe);if(me&&me.status==='pending')toast('Talebin hâlâ onay bekliyor.');route()};
  $('out').onclick=logout;
}
async function logout(){
  if(dirty&&!await ask({title:'Kaydedilmemiş değişiklikler var',text:'Çıkarsanız bu değişiklikler kaybolur.',yes:'Yine de çık',danger:true}))return;
  await sb.auth.signOut({scope:'local'});me=null;site=null;dirty=false;goto('#giris');
}

/* ---------- çerçeve ---------- */
function frame(tab,html){
  const n1=members.filter(m=>m.status==='pending').length,n2=articles.filter(a=>a.status==='submitted').length;
  const T=ADMIN?[['genel','Genel bakış'],['uyeler','Üyeler',n1],['yazilar','Yazılar',n2],['yazarlar','Yazarlar'],['ayarlar','Ayarlar'],['hesap','Hesabım']]:[['yazilar','Yazılarım'],['hesap','Hesabım']];
  root.innerHTML=`<div class="shellp"><header class="pside"><a class="logo" href="../">${LOGO}<span>DOKTRİNOLOJİ<small>${ADMIN?'Yönetim':'Üye'}</small></span></a>
  <nav class="pnav" aria-label="Panel">${T.map(([k,t,n])=>`<a href="#${k}"${k===tab?' aria-current="page"':''}>${t}${n?`<i>${n}</i>`:''}</a>`).join('')}</nav>
  <div class="pfoot"><b>${esc(me.full_name)}</b><span>${esc(me.email)}</span><button class="lk" id="out">Çıkış yap</button></div></header>
  <main class="apage">${html}</main></div>`;
  $('out').onclick=logout;
  scrollTo(0,0);
}
const refresh=()=>loadAll().then(route);

/* ---------- genel bakış ---------- */
const reqCard=m=>`<div class="req">${avatar({name:m.full_name})}<div class="rt"><b>${esc(m.full_name)}</b><span>${esc([m.title,m.email,localDate(m.created_at)].filter(Boolean).join(' · '))}</span>${m.reason?`<p>${esc(m.reason)}</p>`:''}</div>
  <div class="acts"><button class="btn ghost sm" data-ms="rejected" data-id="${m.id}">Reddet</button><button class="btn acc sm" data-ms="approved" data-id="${m.id}">Onayla</button></div></div>`;
function bindReq(){
  root.querySelectorAll('[data-ms]').forEach(b=>b.onclick=()=>setStatus(members.find(m=>m.id===b.dataset.id),b.dataset.ms));
}
async function setStatus(m,s){
  if(s==='suspended'&&!await ask({title:`${m.full_name} askıya alınsın mı?`,text:'Yayındaki yazıları kalır, yeni yazı yazamaz.',yes:'Askıya al',danger:true}))return;
  if(s==='rejected'&&!await ask({title:`${m.full_name} reddedilsin mi?`,text:'Kararınızı sonradan değiştirebilirsiniz.',yes:'Reddet',danger:true}))return;
  if(await run('Kaydediliyor…',()=>ok(sb.rpc('set_member_status',{target:m.id,new_status:s})),{approved:`${m.full_name} artık yazı yazabilir.`,rejected:'Talep reddedildi.',suspended:'Üyelik askıya alındı.'}[s]))await run('',refresh);
}
function viewHome(){
  const p=members.filter(m=>m.status==='pending'),w=articles.filter(a=>a.status==='submitted');
  const tile=(n,t,h)=>`<a class="tile" href="${h}"><b>${n}</b><span>${t}</span></a>`;
  frame('genel',`<div class="ah"><h1>Genel bakış</h1><a class="btn acc" href="#yeni">+ Yeni yazı</a></div>
  <div class="tiles">${tile(p.length,'Üyelik talebi','#uyeler')}${tile(w.length,'Onay bekleyen yazı','#yazilar/submitted')}${tile(articles.filter(a=>a.status==='published').length,'Yayındaki yazı','#yazilar/published')}${tile(members.filter(m=>m.status==='approved').length,'Onaylı üye','#uyeler')}</div>
  <h2 class="ph2">Üyelik talepleri</h2>${p.length?`<div class="reqs">${p.map(reqCard).join('')}</div>`:'<div class="empty">Bekleyen talep yok.</div>'}
  <h2 class="ph2">Onay bekleyen yazılar</h2>${w.length?artTable(w):'<div class="empty">Onay bekleyen yazı yok.</div>'}`);
  bindReq();bindTable();
}

/* ---------- üyeler ---------- */
function viewMembers(){
  const p=members.filter(m=>m.status==='pending'),r=members.filter(m=>m.status!=='pending');
  frame('uyeler',`<div class="ah"><h1>Üyeler</h1></div>
  ${p.length?`<div class="reqs">${p.map(reqCard).join('')}</div>`:''}
  ${r.length?`<table class="tbl"${p.length?' style="margin-top:28px"':''}><thead><tr><th>Üye</th><th class="hm">Yazı</th><th class="hm">Üyelik</th><th>Durum</th><th></th></tr></thead><tbody>${r.map(m=>{const k=Object.keys(authors).find(k=>authors[k].user_id===m.id);
    return `<tr><td class="ti"><b>${esc(m.full_name)}</b><small>${esc(m.email)}</small></td><td class="hm">${k?articles.filter(a=>a.author===k).length:0}</td><td class="hm nw">${localDate(m.created_at)}</td><td><div class="sts">${pill(m.status,MSTATUS)}${m.role==='admin'?'<span class="st x">Yönetici</span>':''}</div></td>
    <td><div class="acts">${m.id===me.id?'<span class="hint">Siz</span>':`<button class="btn ghost sm" data-m="${m.id}">Yönet</button>`}</div></td></tr>`}).join('')}</tbody></table>`:''}`);
  bindReq();
  root.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>memberDialog(members.find(m=>m.id===b.dataset.m)));
}
function memberDialog(m){
  const d=$('dlg'),on=m.status==='approved';
  d.innerHTML=`<div class="din"><h2>${esc(m.full_name)}</h2><p class="dt">${esc([m.title,m.email].filter(Boolean).join(' · '))}</p>${m.reason?`<p class="dt">${esc(m.reason)}</p>`:''}
  <div class="mact">${on?`<button data-a="suspended">Askıya al</button><button data-a="role">${m.role==='admin'?'Yöneticiliği kaldır':'Yönetici yap'}</button>`:'<button data-a="approved">Üyeliği onayla</button>'}
  <button data-a="pw">Geçici şifre ver</button><button data-a="del" class="dg">Hesabı sil</button></div>
  <div class="savebar"><button class="btn ghost" data-a="">Kapat</button></div></div>`;
  d.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{const a=b.dataset.a;d.close();
    if(a==='approved'||a==='suspended')return setStatus(m,a);
    if(a==='role'){const adm=m.role!=='admin';
      if(!await ask({title:adm?`${m.full_name} yönetici olsun mu?`:'Yöneticilik kaldırılsın mı?',text:adm?'Üyeleri, bütün yazıları ve ayarları yönetebilir.':'Yalnızca kendi yazılarını yazabilir.',yes:'Onayla',danger:adm}))return;
      if(await run('Kaydediliyor…',()=>ok(sb.rpc('set_member_role',{target:m.id,new_role:adm?'admin':'member'})),'Yetki değiştirildi.'))await run('',refresh)}
    if(a==='del'){
      if(!await ask({title:`${m.full_name} silinsin mi?`,text:'Hesap ve yayımlanmamış yazılar kalıcı olarak silinir. Yayındaki yazılar kalır.',yes:'Kalıcı olarak sil',danger:true}))return;
      if(await run('Siliniyor…',()=>ok(sb.rpc('remove_member',{target:m.id})),'Hesap silindi.'))await run('',refresh)}
    if(a==='pw'){
      const abc='abcdefghjkmnpqrstuvwxyz23456789',pw=[...crypto.getRandomValues(new Uint32Array(14))].map(n=>abc[n%abc.length]).join('');
      if(!await ask({title:'Geçici şifre verilsin mi?',text:`${m.full_name} mevcut şifresiyle giremez, açık oturumları kapanır.`,yes:'Şifre oluştur'}))return;
      if(await run('Kaydediliyor…',()=>ok(sb.rpc('set_member_password',{target:m.id,new_password:pw})))){
        d.innerHTML=`<form method="dialog" class="din"><h2>Geçici şifre</h2><p class="dt">Üyeye iletin. Bu pencere kapanınca bir daha gösterilmez.</p><p class="code">${pw}</p><div class="savebar"><button class="btn acc">Tamam</button></div></form>`;d.showModal()}}
  });
  d.showModal();
}

/* ---------- yazılar ---------- */
const canEdit=a=>ADMIN||a.status!=='published';
const artTable=A=>`<table class="tbl"><thead><tr><th>Başlık</th>${ADMIN?'<th class="hm">Yazar</th>':''}<th class="hm">Kategori</th><th class="hm">Tarih</th><th>Durum</th><th></th></tr></thead><tbody>
  ${A.map(a=>`<tr><td class="ti"><a href="${canEdit(a)?'#yaz/'+a.id:`../yazi/${esc(a.slug)}/`}">${esc(a.title)}</a></td>${ADMIN?`<td class="hm">${esc(au(a.author).name)}</td>`:''}<td class="hm">${esc(a.cat)}</td><td class="hm nw">${trDate(a.date)}</td>
  <td><div class="sts">${pill(a.status,STATUS)}${ADMIN&&a.featured?'<span class="st x">Öne çıkan</span>':''}${a.sample?'<span class="st x">Örnek</span>':''}</div></td>
  <td><div class="acts">${canEdit(a)?`<a class="btn ghost sm" href="#yaz/${a.id}">${ADMIN&&a.status==='submitted'?'İncele':'Düzenle'}</a><button class="btn danger sm" data-del="${a.id}">Sil</button>`:`<a class="btn ghost sm" href="../yazi/${esc(a.slug)}/">Oku</a>`}</div></td></tr>`).join('')}</tbody></table>`;
function bindTable(){
  root.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const a=articles.find(x=>x.id===b.dataset.del);
    if(!await ask({title:'Yazı silinsin mi?',text:`"${a.title}" kalıcı olarak silinir.`,yes:'Sil',danger:true}))return;
    if(await run('Siliniyor…',async()=>{const d=await ok(sb.from('articles').delete().eq('id',a.id).select('id'));if(!d.length)throw new Error('Bu yazı silinemedi. Yayına alınmış olabilir.')},'Yazı silindi.'))await run('',refresh)});
}
function viewList(){
  const F=[['','Tümü'],['submitted','Onay bekleyen'],['returned','Düzeltme istenen'],['published','Yayında'],['draft','Taslak']],A=articles.filter(a=>!filter||a.status===filter);
  frame('yazilar',`<div class="ah"><h1>${ADMIN?'Yazılar':'Yazılarım'}</h1><a class="btn acc" href="#yeni">+ Yeni yazı</a></div>
  ${articles.length?`<div class="chips" style="margin-bottom:16px">${F.map(([k,t])=>[k,t,k?articles.filter(a=>a.status===k).length:articles.length]).filter(([k,,n])=>!k||n||k===filter).map(([k,t,n])=>`<a class="chip${k===filter?' on':''}" href="#yazilar${k?'/'+k:''}">${t} ${n}</a>`).join('')}</div>`:''}
  ${A.length?artTable(A):`<div class="empty">${articles.length?'Bu durumda yazı yok.':'Henüz yazı yok.'}</div>`}`);
  bindTable();
}

/* ---------- editör ---------- */
const TEMPLATE='```motor Motorun başlığı\n<p>Değer: <b id="v">50</b></p>\n<input type="range" id="r" min="0" max="100" value="50" style="width:100%">\n<script>r.oninput=()=>v.textContent=r.value<\/script>\n```';
// 1011 kuralına uymayan ilk noktayı açıklar, sorun yoksa boş döner
function ruleError(a){
  const wc=wordCount(a.body);
  if(!a.body.trim())return 'Yazı boş.';
  if(wc>WORD_LIMIT)return `1011 kuralı: yazı en fazla ${WORD_LIMIT} kelime olabilir. Şu an ${wc} kelime, ${wc-WORD_LIMIT} kelime kısaltın.`;
  if(hasHeading(a.body))return '1011 kuralı: yazıda tek başlık olur. Lütfen "#" ile başlayan ara başlık satırlarını kaldırın.';
  if(hasInlineImage(a.body))return '1011 kuralı: yazıda tek görsel olur. Lütfen yazının içindeki görselleri kaldırın.';
  if(!a.cover)return '1011 kuralı: yazıya bir görsel ekleyin.';
  return '';
}
async function viewEdit(id){
  let a;
  if(id){
    busy('Yazı açılıyor…');
    try{a=await ok(sb.from('articles').select('*').eq('id',id).maybeSingle())}catch(e){toast(friendly(e),true)}finally{busy('')}
    if(!a||!canEdit(a)){goto('#yazilar');return}
  }else a={id:null,slug:'',title:'',dek:'',cat:site.categories[0]||'',author:me.author||Object.keys(authors)[0]||'',date:day(new Date()),cover:'',status:'draft',featured:false,review_note:'',body:''};
  ed=a;
  const st=a.status,isNew=!a.id;
  const btns=ADMIN?(st==='published'?[['draft','Yayından kaldır'],['published','Güncelle']]:st==='submitted'?[['returned','Düzeltme iste'],['published','Yayımla']]:[['draft','Taslak kaydet'],['published','Yayımla']])
    :[['draft',st==='submitted'?'Taslağa geri al':'Taslak kaydet'],['submitted',st==='submitted'?'Güncelle':'Onaya gönder']];
  frame('yazilar',`<div class="ah"><div class="edt"><h1>${isNew?'Yeni yazı':ADMIN&&st==='submitted'?'Yazıyı incele':'Yazıyı düzenle'}</h1>${isNew?'':pill(st,STATUS)}</div>
  <div class="savebar"><a class="btn ghost" href="#yazilar">Vazgeç</a>${btns.map(([s,t],i)=>`<button class="btn ${i?'acc':'ghost'}" data-save="${s}">${t}</button>`).join('')}</div></div>
  ${a.review_note?`<div class="noteb"><b>Editör notu</b><p>${esc(a.review_note)}</p></div>`:''}
  <div class="edgrid"><div class="panel">
    <label class="fld">Başlık<input id="e-title" value="${esc(a.title)}" maxlength="200"></label>
    <label class="fld">Özet<textarea id="e-dek" maxlength="500" style="min-height:80px">${esc(a.dek)}</textarea></label>
    ${ADMIN?`<label class="fld">Yazının adresi<input id="e-slug" value="${esc(a.slug)}" maxlength="80"${st==='published'?' disabled':''}></label>`:''}
    <div class="frow">
      ${ADMIN?`<label class="fld">Yazar<select id="e-author">${Object.entries(authors).map(([k,u])=>`<option value="${esc(k)}"${k===a.author?' selected':''}>${esc(u.name)}</option>`).join('')}</select></label>`:''}
      <label class="fld">Kategori<select id="e-cat">${[...new Set([...site.categories,a.cat].filter(Boolean))].map(c=>`<option${c===a.cat?' selected':''}>${esc(c)}</option>`).join('')}</select></label>
      ${ADMIN?`<label class="fld">Tarih<input id="e-date" type="date" value="${esc(a.date)}"></label>`:''}
    </div>
    <div class="fld">Görsel<div class="covpick"><div class="cov" id="e-cov"></div><div><button class="btn ghost sm" id="e-up" type="button">Görsel yükle</button> <button class="btn ghost sm" id="e-rm" type="button">Kaldır</button></div></div></div>
    ${ADMIN?`<label class="chk"><input type="checkbox" id="e-feat"${a.featured?' checked':''}>Ana sayfadaki büyük slaytta öne çıkar</label>`:''}
    <div class="fld" style="margin-bottom:0">Yazı
      <div><div class="tb" role="toolbar" aria-label="Biçimlendirme">
        <button type="button" data-w="**|**|kalın" title="Kalın"><b>K</b></button><button type="button" data-w="*|*|italik" title="İtalik"><i>İ</i></button>
        <button type="button" data-l="> " title="Öne çıkan alıntı">Alıntı</button><button type="button" data-l="- " title="Madde listesi">Liste</button>
        <button type="button" data-w="[|](https://)|bağlantı metni" title="Bağlantı">Bağlantı</button>
        <select id="e-eng" aria-label="Motor ekle"><option value="">Motor ekle…</option>${Object.entries(ENGINE_NAMES).map(([k,n])=>`<option value="${k}">${esc(n)}</option>`).join('')}<option value="ozel">Kendi motorum (HTML)</option></select>
      </div><textarea id="body-in" spellcheck="true" maxlength="80000" aria-label="Yazı metni">${esc(a.body)}</textarea><div class="wc" id="e-wc" aria-live="polite"></div></div>
      <details class="help"><summary>Yazım ipuçları</summary><ul>
        <li><b>1011 kuralı:</b> en fazla ${WORD_LIMIT} kelime, 1 başlık, 1 görsel.</li>
        <li>Paragrafları boş bir satırla ayırın.</li>
        <li><code>**kalın**</code>, <code>*italik*</code>, <code>&gt; alıntı</code>, <code>- madde</code>, <code>[metin](https://adres)</code></li>
        <li>Kendi motorunuz, <code>\`\`\`motor Başlık</code> ile başlayıp <code>\`\`\`</code> ile biten bloğa yazdığınız HTML, CSS ve JavaScript'tir.</li></ul></details>
    </div>
  </div>
  <div class="prev"><div class="ph">ÖNİZLEME</div><div class="pin" id="pv"></div></div></div>`);

  const ta=$('body-in');
  const read=()=>{a.title=$('e-title').value.trim();a.dek=$('e-dek').value.trim();a.cat=$('e-cat').value;a.body=ta.value;
    if(ADMIN){a.slug=slugify($('e-slug').value);a.author=$('e-author').value;a.date=$('e-date').value||day(new Date());a.featured=$('e-feat').checked}};
  let pt;const preview=()=>{clearTimeout(pt);pt=setTimeout(()=>{if(!$('pv')||$('body-in')!==ta)return;read();
    const wc=wordCount(a.body),u=au(a.author);
    $('e-wc').textContent=`${wc} / ${WORD_LIMIT} kelime`+(wc>WORD_LIMIT?` · ${wc-WORD_LIMIT} kelime fazla`:'');$('e-wc').classList.toggle('over',wc>WORD_LIMIT);
    $('pv').innerHTML=`<div class="acov"><div class="cov">${coverArt(a.cover)}</div></div><header class="ahead"><p class="kick2"><a>${esc(a.cat)}</a><span>${trDate(a.date)}</span><span>${readMinutes(a.body)} dk okuma</span></p><h1>${esc(a.title||'Başlıksız yazı')}</h1><p class="dek">${esc(a.dek)}</p><div class="by">${avatar(u)}<div><b>${esc(u.name)}</b><small>${esc(u.role)}</small></div></div></header>
    <div class="body">${render(a.body,{img:src})}</div>`;
    $('pv').querySelectorAll('.engine[data-engine]').forEach(el=>{const f=ENGINES[el.dataset.engine];if(f)f(el);else el.textContent='Bilinmeyen motor: '+el.dataset.engine});
  },250)};
  const showCov=()=>{$('e-cov').innerHTML=coverArt(a.cover);$('e-rm').hidden=!a.cover};
  const touch=()=>{dirty=true;preview()};
  if(ADMIN){let t=!isNew;$('e-title').addEventListener('input',()=>{if(!t)$('e-slug').value=slugify($('e-title').value)});$('e-slug').oninput=()=>t=true}
  root.querySelector('.panel').addEventListener('input',e=>{if(e.target.id!=='e-eng')touch()});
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
    if(!authors[a.author]){toast('Lütfen önce Yazarlar bölümünden bir yazar ekleyin.',true);return}
    if(status==='published'||status==='submitted'){const e=ruleError(a);if(e){toast(e,true);return}}
    let note='';
    if(status==='returned'){note=await ask({title:'Düzeltme iste',yes:'Yazara geri gönder',field:'Yazara notunuz'});if(note===null)return}
    if(status==='draft'&&st==='published'&&!await ask({title:'Yazı yayından kaldırılsın mı?',text:'Taslak olarak saklanır.',yes:'Yayından kaldır',danger:true}))return;
    const done=await run(status==='published'?'Yayımlanıyor…':status==='submitted'?'Gönderiliyor…':'Kaydediliyor…',async()=>{
      a.cover=await upload(a.cover);
      const row={title:a.title,dek:a.dek,cat:a.cat,cover:a.cover,body:a.body,status,minutes:Math.min(60,readMinutes(a.body)),engine:engineLabel(a.body).slice(0,200)};
      if(ADMIN)Object.assign(row,{author:a.author,date:a.date,featured:a.featured,...(status==='returned'?{review_note:note}:{})});
      if(a.id){
        if(ADMIN&&st!=='published'&&a.slug)row.slug=a.slug;
        const d=await ok(sb.from('articles').update(row).eq('id',a.id).eq('updated_at',a.updated_at).select('id,updated_at'));
        if(!d.length)throw new Error('Yazı bu sırada başka biri tarafından değiştirildi. Metninizi kopyalayıp sayfayı yenileyin.');
      }else{
        // Adres başlıktan türetilir. Üye için aynı adres varsa sonuna kısa bir ek konur.
        const base=(ADMIN&&a.slug)||slugify(a.title)||'yazi';row.author=a.author;row.slug=base;
        let r=await sb.from('articles').insert(row).select('id').single();
        if(r.error?.code==='23505'&&!ADMIN){row.slug=`${base}-${Math.random().toString(36).slice(2,6)}`;r=await sb.from('articles').insert(row).select('id').single()}
        if(r.error)throw r.error;a.id=r.data.id;
      }
      await loadAll();
    },{published:'Yazı yayında.',submitted:'Yazı onaya gönderildi.',returned:'Yazı düzeltme için geri gönderildi.',draft:st==='published'?'Yazı yayından kaldırıldı.':'Taslak kaydedildi.'}[status]);
    if(!done)return;
    dirty=false;goto(status==='draft'?'#yaz/'+a.id:'#yazilar');
  };
  root.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>save(b.dataset.save));
  showCov();preview();
}

/* ---------- yazarlar ---------- */
function viewAuthors(){
  frame('yazarlar',`<div class="ah"><h1>Yazarlar</h1><button class="btn acc" id="na">+ Yeni yazar</button></div>
  <div class="acards">${Object.values(authors).map(u=>`<div class="acard">${avatar(u)}<b>${esc(u.name)}</b><span>${esc(u.role)}</span><span>${articles.filter(a=>a.author===u.id).length} yazı${u.user_id?' · Üye':''}</span><div class="acts"><button class="btn ghost sm" data-ea="${esc(u.id)}">Düzenle</button>${u.user_id?'':`<button class="btn danger sm" data-da="${esc(u.id)}">Sil</button>`}</div></div>`).join('')||'<div class="empty">Henüz yazar yok.</div>'}</div>`);
  const open=key=>{
    const u={name:'',role:'',bio:'',color:'#1a2ad1',photo:'',...(key?authors[key]:{})},d=$('dlg');
    d.innerHTML=`<form class="din" id="af"><h2>${key?'Yazarı düzenle':'Yeni yazar'}</h2>
      <label class="fld">Ad soyad<input id="a-name" value="${esc(u.name)}" maxlength="80" required></label>
      <label class="fld">Unvan<input id="a-role" value="${esc(u.role)}" maxlength="120"></label>
      <label class="fld">Kısa biyografi<textarea id="a-bio" maxlength="1000" style="min-height:90px">${esc(u.bio)}</textarea></label>
      <div class="fld">Fotoğraf<div class="covpick"><span id="a-ph"></span><button class="btn ghost sm" type="button" id="a-up">Fotoğraf yükle</button><button class="btn ghost sm" type="button" id="a-rm">Kaldır</button><label class="hint" style="display:flex;align-items:center;gap:8px">Renk<input type="color" id="a-color" value="${esc(u.color)}" style="width:44px;min-height:36px;padding:2px"></label></div></div>
      <div class="savebar"><button class="btn ghost" type="button" id="a-x">Vazgeç</button><button class="btn acc" type="submit">Kaydet</button></div></form>`;
    const ph=()=>{$('a-ph').innerHTML=avatar({...u,name:$('a-name').value||'?',color:$('a-color').value});$('a-rm').hidden=!u.photo};
    ph();$('a-color').oninput=ph;$('a-name').oninput=ph;
    $('a-up').onclick=()=>pickImage(p=>{u.photo=p;ph()},400,true);
    $('a-rm').onclick=()=>{u.photo='';ph()};
    $('a-x').onclick=()=>d.close();
    $('af').onsubmit=async e=>{e.preventDefault();
      const row={name:$('a-name').value.trim(),role:$('a-role').value.trim(),color:$('a-color').value,bio:$('a-bio').value.trim()};
      if(!row.name)return;
      if(await run('Kaydediliyor…',async()=>{row.photo=await upload(u.photo);
        if(key)await ok(sb.from('authors').update(row).eq('id',key));
        else{const b=slugify(row.name)||'yazar';let k=b;for(let n=2;authors[k];n++)k=`${b}-${n}`;await ok(sb.from('authors').insert({...row,id:k}))}
        await loadAll()},'Kaydedildi.')){d.close();viewAuthors()}};
    d.showModal();
  };
  $('na').onclick=()=>open(null);
  root.querySelectorAll('[data-ea]').forEach(b=>b.onclick=()=>open(b.dataset.ea));
  root.querySelectorAll('[data-da]').forEach(b=>b.onclick=async()=>{const u=authors[b.dataset.da];
    if(articles.some(a=>a.author===u.id)){toast('Bu yazarın yazıları var. Önce yazıları silin ya da başka bir yazara aktarın.',true);return}
    if(!await ask({title:`${u.name} silinsin mi?`,yes:'Sil',danger:true}))return;
    if(await run('Siliniyor…',()=>ok(sb.from('authors').delete().eq('id',u.id)),'Yazar silindi.'))await run('',refresh)});
}

/* ---------- ayarlar ve hesap ---------- */
function viewSettings(){
  frame('ayarlar',`<div class="ah"><h1>Ayarlar</h1></div>
  <form class="panel narrow" id="sf">
    <label class="fld">Site tanıtım cümlesi<small>Arama sonuçlarında ve paylaşım önizlemelerinde kullanılır.</small><textarea id="s-tag" style="min-height:80px">${esc(site.tagline)}</textarea></label>
    <label class="fld">Site adresi<input id="s-url" type="url" value="${esc(site.url)}" required></label>
    <label class="fld">Kategoriler<small>Her satıra bir kategori</small><textarea id="s-cats" style="min-height:140px">${esc(site.categories.join('\n'))}</textarea></label>
    <div class="savebar"><button class="btn acc" type="submit">Kaydet</button></div>
  </form>`);
  $('sf').addEventListener('input',()=>dirty=true);
  $('sf').onsubmit=async e=>{e.preventDefault();
    const v={tagline:$('s-tag').value.trim(),url:$('s-url').value.trim().replace(/\/*$/,'/'),categories:[...new Set($('s-cats').value.split('\n').map(x=>x.trim()).filter(Boolean))]};
    if(!v.categories.length){toast('En az bir kategori olmalı.',true);return}
    if(await run('Kaydediliyor…',async()=>{site=await ok(sb.from('settings').update(v).eq('id',true).select().single())},'Ayarlar kaydedildi.')){dirty=false;viewSettings()}};
}
function viewAccount(){
  frame('hesap',`<div class="ah"><h1>Hesabım</h1></div>
  <form class="panel narrow" id="pf"><input type="email" autocomplete="username" value="${esc(me.email)}" hidden>${pass('p-1','Yeni şifre','new-password',10)}<div class="savebar"><button class="btn acc" type="submit">Şifreyi değiştir</button></div></form>`);
  eyes();
  $('pf').onsubmit=async e=>{e.preventDefault();if(await run('Kaydediliyor…',()=>ok(sb.auth.updateUser({password:$('p-1').value})),'Şifreniz değiştirildi.'))$('pf').reset()};
}

/* ---------- yönlendirme ---------- */
let lastHash=location.hash;
function goto(h){if(location.hash===h)route();else location.hash=h}
async function route(){
  if(!sb)return door('<h1>Üyelik yakında</h1><p class="dt">Üyelik sistemi henüz açılmadı.</p>');
  const [h,arg]=decodeURIComponent(location.hash.slice(1)).split('/');
  if(!me)return viewDoor(h);
  if(ADMIN&&!me.admin){door('<h1>Yönetim paneli</h1><p class="dt">Bu hesabın yönetici yetkisi yok.</p><div class="dbtn"><a class="btn acc" href="../uye/">Üye sayfama git</a><button class="btn ghost" id="out">Çıkış yap</button></div>');$('out').onclick=logout;return}
  if(me.status!=='approved')return viewWaiting();
  if(!site&&!await run('Yükleniyor…',loadAll)){door('<h1>Bağlantı kurulamadı</h1><div class="dbtn"><button class="btn acc" id="re">Tekrar dene</button></div>');$('re').onclick=route;return}
  if(h==='yeni')return viewEdit(null);
  if(h==='yaz')return viewEdit(arg);
  if(h==='hesap')return viewAccount();
  if(ADMIN){
    if(h==='uyeler')return viewMembers();
    if(h==='yazarlar')return viewAuthors();
    if(h==='ayarlar')return viewSettings();
    if(h!=='yazilar')return viewHome();
  }
  filter=STATUS[arg]?arg:'';viewList();
}
addEventListener('hashchange',async()=>{
  if(dirty){
    const next=location.hash;history.replaceState(null,'',lastHash||'#');
    if(!await ask({title:'Kaydedilmemiş değişiklikler var',text:'Sayfadan ayrılırsanız bu değişiklikler kaybolur.',yes:'Yine de ayrıl',danger:true}))return;
    dirty=false;history.replaceState(null,'',next);
  }
  lastHash=location.hash;route();
});
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
addEventListener('message',e=>{if(e.data&&e.data.dokH)for(const f of document.querySelectorAll('.engine iframe'))if(f.contentWindow===e.source)f.style.height=Math.min(Math.max(e.data.dokH,60),3000)+'px'});
(async()=>{if(sb){busy('Yükleniyor…');try{await loadMe()}catch(e){toast(friendly(e),true)}busy('')}route()})();
