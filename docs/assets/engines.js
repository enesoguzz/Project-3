const $=id=>document.getElementById(id);
function food(el){
  el.innerHTML=`<div class="ehead"><b>Tehlike bölgesi simülatörü</b><small>Basitleştirilmiş eğitim modeli, laboratuvar sonucu değildir</small></div>
  <div class="fe"><div>
    <div class="rng"><div><label for="ft2">Ortam sıcaklığı</label><output id="tv"></output></div><input type="range" id="ft2" min="0" max="70" value="30"><div class="zone" aria-hidden="true"><b id="zm"></b></div><div class="zl"><span style="left:0">0 °C</span><span style="left:7.14%">5</span><span style="left:85.7%">60</span><span style="right:0">70 °C</span></div></div>
    <div class="rng"><div><label for="fh">Bekleme süresi</label><output id="hv"></output></div><input type="range" id="fh" min="0" max="480" step="15" value="240"></div>
    <div class="verdict" id="vd"></div>
  </div><div>
    <small style="color:var(--mute)">Başlangıçta 100 bakteri varsa, tahmini sayı</small>
    <div class="big" id="cnt"></div>
    <div class="thermo" id="th" aria-hidden="true"></div>
    <div class="scale"><span>0 sa</span><span id="hend"></span></div>
  </div></div>`;
  const g=T=>T<5||T>60?Infinity:20*2**((37-Math.min(T,37))/8)*(T>45?1+(T-45)/4:1);
  const draw=()=>{
    const T=+$('ft2').value,m=+$('fh').value,gt=g(T);
    $('tv').textContent=T+' °C';$('hv').textContent=m<60?m+' dk':(m/60).toLocaleString('tr-TR',{maximumFractionDigits:2})+' saat';
    $('zm').style.left=`calc(${T/70*100}% - 2px)`;
    const N=k=>Math.min(100*2**(k/gt),1e12);
    const n=isFinite(gt)?N(m):100;
    $('cnt').textContent=n>=1e12?'trilyonlarca':Math.round(n).toLocaleString('tr-TR');
    const bars=16,top=Math.max(Math.log10(n)-2,2);$('th').innerHTML=Array.from({length:bars},(_,i)=>{const v=isFinite(gt)?Math.log10(N(m*(i+1)/bars)):2;return `<i style="height:${Math.max(3,(v-2)/top*100)}%"></i>`}).join('');
    $('hend').textContent=$('hv').textContent;
    const lim=T>32?60:120;let c,t;
    if(T<5){c='v0';t='Buzdolabı sıcaklığı: büyüme çok yavaş. Yine de saklama süresine dikkat edin.'}
    else if(T>60){c='v0';t='Sıcak tutma: 60 °C üzerinde çoğu bakteri çoğalamaz.'}
    else if(m<=lim){c='v1';t=`Tehlike bölgesindesiniz ama ${lim===60?'bir':'iki'} saat sınırının içindesiniz. Bir an önce soğutun ya da tüketin.`}
    else{c='v2';t=`${lim===60?'32 °C üzerinde bir saat':'İki saat'} sınırı aşıldı. Yaygın öneri bu yemeğin atılmasıdır.`}
    $('vd').className='verdict '+c;$('vd').textContent=t;
  };
  $('ft2').oninput=draw;$('fh').oninput=draw;draw();
}

/* matrix engine */
function matrix(el){
  const P=[[[2,1,-1,8],[-3,-1,2,-11],[-2,1,2,-3]],[[1,1,1,6],[0,2,5,-4],[2,5,-1,27]],[[1,2,3,6],[2,4,6,12],[1,1,1,3]]];
  const V=['x','y','z'];let pi=0,S=null,si=0;
  el.innerHTML=`<div class="ehead"><b>Gauss eliminasyonu motoru</b><small>Kısmi pivotlama ile 3 × 3 sistem</small></div>
  <div class="eqs" id="me"></div>
  <div class="row"><button class="btn acc" id="ms">Çöz</button><button class="btn ghost" id="mp">← Önceki</button><button class="btn ghost" id="mn">Sonraki →</button><button class="btn ghost" id="mx">Başka örnek</button></div>
  <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px"><b id="mt"></b><small id="mc" style="color:var(--mute)"></small></div>
  <div class="mat" id="mm"></div><div class="dots" id="md"></div><p id="mnote" style="margin:12px 0 0;font-size:15px;color:var(--mute)"></p><div id="mr"></div>`;
  const f=v=>{const r=Math.round(v*1e4)/1e4;return (Object.is(r,-0)?0:r).toLocaleString('tr-TR',{maximumFractionDigits:4})};
  const cp=a=>a.map(r=>r.slice());
  const inputs=m=>{$('me').innerHTML=m.map((r,i)=>`<div class="eq">${V.map((v,j)=>`<input id="m${i}${j}" inputmode="decimal" aria-label="Denklem ${i+1} ${v} katsayısı" value="${r[j]}"><span>${v}${j<2?' +':' ='}</span>`).join('')}<input id="m${i}3" inputmode="decimal" aria-label="Denklem ${i+1} sağ taraf" value="${r[3]}"></div>`).join('')};
  const read=()=>{const m=[];for(let i=0;i<3;i++){m.push([]);for(let j=0;j<4;j++){const v=parseFloat($('m'+i+j).value.replace(',','.'));if(!isFinite(v))return null;m[i].push(v)}}return m};
  const solve=m=>{const a=cp(m),L=[{a:cp(a),t:'Başlangıç matrisi',d:'Denklemler genişletilmiş matrise yerleşti.',h:[]}];let det=1;
    for(let k=0;k<3;k++){let i=k,x=Math.abs(a[k][k]);for(let j=k+1;j<3;j++)if(Math.abs(a[j][k])>x){i=j;x=Math.abs(a[j][k])}
      if(x<1e-12)return{L,sing:1};
      if(i!==k){[a[k],a[i]]=[a[i],a[k]];det=-det;L.push({a:cp(a),t:`Satır değişimi R${k+1} ↔ R${i+1}`,d:`${k+1}. sütundaki en büyük eleman pivot konumuna alındı.`,p:k,h:[k,i]})}
      else L.push({a:cp(a),t:`Pivot ${f(a[k][k])}`,d:'En büyük eleman zaten pivot konumunda.',p:k,h:[k]});
      det*=a[k][k];
      for(let r=k+1;r<3;r++){const c=a[r][k]/a[k][k];if(Math.abs(c)<1e-15)continue;for(let j=k;j<4;j++)a[r][j]-=c*a[k][j];a[r][k]=0;L.push({a:cp(a),t:`R${r+1} ← R${r+1} − ${f(c)} · R${k+1}`,d:`Çarpan ${f(c)}. ${r+1}. satırın ${k+1}. sütunu sıfırlandı.`,p:k,h:[r]})}}
    const x=[0,0,0];for(let i=2;i>=0;i--){let s=a[i][3];for(let j=2;j>i;j--)s-=x[j]*a[i][j];x[i]=s/a[i][i];L.push({a:cp(a),t:`Geri yerine koyma x${i+1}`,d:`x${i+1} = ${f(x[i])}`,h:[i],x:x.slice(),u:i})}
    return{L,x,det}};
  const show=()=>{const s=S.L[si];$('mt').textContent=s.t;$('mc').textContent=`Adım ${si+1} / ${S.L.length}`;$('mnote').textContent=s.d;
    $('mm').innerHTML=s.a.map((r,i)=>r.map((v,j)=>`${j===3?'<div class="sep"></div>':''}<div class="cell${Math.abs(v)<1e-12?' z':''}${s.p===i&&j===i?' p':s.h.includes(i)?' h':''}">${f(v)}</div>`).join('')).join('');
    $('md').innerHTML=S.L.map((_,i)=>`<i class="${i<=si?'on':''}"></i>`).join('');
    $('mp').disabled=si===0;$('mn').disabled=si===S.L.length-1;
    let h='';if(S.sing&&si===S.L.length-1)h='<div class="warn">Sıfırdan farklı pivot bulunamadı: determinant 0. Sistemin tek bir çözümü yok.</div>';
    else if(s.x)h='<div class="res">'+[0,1,2].map(i=>`<div><small>x${i+1}</small><strong>${i>=s.u?f(s.x[i]):'?'}</strong></div>`).join('')+'</div>'+(si===S.L.length-1?`<p style="margin:10px 0 0;font-size:14px;color:var(--mute)">Determinant ${f(S.det)}</p>`:'');
    $('mr').innerHTML=h};
  const run=()=>{const m=read();if(!m){$('mr').innerHTML='<div class="warn">Lütfen tüm kutulara sayı girin.</div>';return}S=solve(m);si=0;show()};
  inputs(P[0]);run();
  $('ms').onclick=run;$('mn').onclick=()=>{if(si<S.L.length-1){si++;show()}};$('mp').onclick=()=>{if(si>0){si--;show()}};
  $('mx').onclick=()=>{pi=(pi+1)%P.length;inputs(P[pi]);run()};
}

export const ENGINES={'tehlike-bolgesi':food,'gauss':matrix};
