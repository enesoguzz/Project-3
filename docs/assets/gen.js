// Doktrinoloji: içerikten üretilen dosyalar (sayfa iskeletleri, site haritası, RSS).
// scripts/build.mjs kullanır; scripts/sync.mjs de veritabanından içerik çektikten sonra onu çalıştırır.
import {esc} from './md.js?v=9';

// Tarayıcı önbelleği: sitenin kodu (CSS/JS) her değiştiğinde bu sayıyı artırın.
export const V='9';

const FONTS=`<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700;800&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet">`;
const LOGO=`<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" fill="var(--acc)"/><path d="M9 8h6.5a8 8 0 0 1 0 16H9z" fill="none" stroke="#fff" stroke-width="3"/><rect x="13" y="13.5" width="5" height="5" fill="#fff"/></svg>`;

export const siteUrl=site=>String(site.url||'').replace(/\/*$/,'/');
const published=ix=>ix.articles.filter(a=>a.status==='published').sort((a,b)=>b.date.localeCompare(a.date));
const imageOf=(site,a)=>a&&/^https:/.test(a.cover)?a.cover:siteUrl(site)+(a&&a.cover&&!a.cover.startsWith('builtin:')?a.cover:'assets/og.png');

export function shell(site,{title,desc,path='',base='',art=null,kind='home'}){
  const url=siteUrl(site)+path,img=imageOf(site,art),au=art&&site.authors[art.author];
  const ld=art?{'@context':'https://schema.org','@type':'Article',headline:art.title,description:art.dek,datePublished:art.date,image:img,mainEntityOfPage:url,author:{'@type':'Person',name:au?au.name:site.title},publisher:{'@type':'Organization',name:site.title}}:{'@context':'https://schema.org','@type':'WebSite',name:site.title,url:siteUrl(site),description:site.tagline};
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${base?`<base href="${esc(base)}">\n`:''}${kind==='404'?'<meta name="robots" content="noindex">':`<link rel="canonical" href="${esc(url)}">`}
<meta name="dok:kind" content="${kind}">${art?`\n<meta name="dok:slug" content="${esc(art.slug)}">`:''}
<meta property="og:site_name" content="${esc(site.title)}">
<meta property="og:type" content="${art?'article':'website'}">
<meta property="og:title" content="${esc(art?art.title:title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:locale" content="tr_TR">${art?`\n<meta property="article:published_time" content="${esc(art.date)}">\n<meta property="article:section" content="${esc(art.cat)}">`:''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="feed.xml">
${FONTS}
<link rel="stylesheet" href="assets/site.css?v=${V}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script>
</head>
<body>
<div id="prog"></div>
<nav><div class="nb">
  <span></span>
  <a class="logo" href="./" aria-label="Doktrinoloji ana sayfa">${LOGO}DOKTRİNOLOJİ</a>
  <button class="mb" id="mb" aria-label="Menüyü aç" aria-expanded="false" aria-controls="side"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M9 18h12" stroke="currentColor" stroke-width="2"/></svg></button>
</div></nav>
<div class="scrim" id="scrim" hidden></div>
<aside class="side" id="side" aria-label="Menü" aria-hidden="true"></aside>
<main id="app"><div class="band boot"><div class="wrap"><h1>${esc(art?art.title:site.title)}</h1><p>${esc(desc)}</p><noscript><p>Bu siteyi görüntülemek için tarayıcınızda JavaScript'in açık olması gerekir.</p></noscript></div></div></main>
<footer class="band" id="foot"></footer>
<script type="module" src="assets/app.js?v=${V}"></script>
</body>
</html>
`;
}

export function sitemap(site,ix){
  const u=siteUrl(site),arts=published(ix);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${esc(u)}</loc>${arts[0]?`<lastmod>${arts[0].date}</lastmod>`:''}</url>\n${arts.map(a=>`<url><loc>${esc(u)}yazi/${a.slug}/</loc><lastmod>${a.date}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

export function feed(site,ix){
  const u=siteUrl(site),arts=published(ix).slice(0,30);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n<title>${esc(site.title)}</title>\n<link>${esc(u)}</link>\n<description>${esc(site.tagline)}</description>\n<language>tr</language>\n<atom:link href="${esc(u)}feed.xml" rel="self" type="application/rss+xml"/>\n${arts.map(a=>`<item><title>${esc(a.title)}</title><link>${esc(u)}yazi/${a.slug}/</link><guid>${esc(u)}yazi/${a.slug}/</guid><pubDate>${new Date(a.date+'T09:00:00Z').toUTCString()}</pubDate><dc:creator>${esc((site.authors[a.author]||{}).name||site.title)}</dc:creator><category>${esc(a.cat)}</category><description>${esc(a.dek)}</description></item>`).join('\n')}\n</channel>\n</rss>\n`;
}

// İçerikten üretilen bütün dosyalar: yol -> içerik
export function genAll(site,ix){
  const u=siteUrl(site),out={};let rootPath='/';try{rootPath=new URL(u).pathname}catch(e){}
  out['index.html']=shell(site,{title:`${site.title} · Genç doktrinler`,desc:site.tagline,kind:'home'});
  out['404.html']=shell(site,{title:`Sayfa bulunamadı · ${site.title}`,desc:'Aradığınız sayfa bulunamadı.',base:rootPath,kind:'404'});
  for(const a of published(ix))out[`yazi/${a.slug}/index.html`]=shell(site,{title:`${a.title} · ${site.title}`,desc:a.dek,path:`yazi/${a.slug}/`,base:'../../',art:a,kind:'article'});
  out['sitemap.xml']=sitemap(site,ix);
  out['feed.xml']=feed(site,ix);
  out['robots.txt']=`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /uye/\n\nSitemap: ${u}sitemap.xml\n`;
  return out;
}
