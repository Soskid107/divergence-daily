const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'css/style.css'),'utf8');
const js=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const views=['overview','trust','act','evidence','onchain','cohorts-sec','findings','archive','brief','method'];
for(const v of views){
  if(!html.includes(`data-view="${v}"`)) throw new Error('missing view '+v);
  if(!html.includes(`href="#/${v}"`)) throw new Error('missing menu link '+v);
  if(!css.includes(`body[data-route="${v}"] [data-view="${v}"]`)) throw new Error('missing route css '+v);
}
for(const needle of ['id="overview"','Detailed overview','data-mirror="breadthBig"','id="viewBar"','← Overview','hashchange','routeFromHash']) {
  if(!html.includes(needle)&&!js.includes(needle)) throw new Error('missing '+needle);
}
console.log('router PASS views='+views.length);
// Refinement: separate Act tools, clean attribution, live badge, counter/flip visual
for(const needle of ['Separate tools','Tool 1 · Watchlist','Tool 2 · Pool size check','id="liveBadge"','assets/counter-flip.webp','id="counterDots"','id="flipFill"','Powered by CoinGecko data · Solana network']) {
  if(!html.includes(needle)) throw new Error('missing refinement '+needle);
}
const beforeMethod=html.split('<details id="method"')[0];
for(const banned of ['class="endpoint"','GET /coins','GET /search','GET /api/v3','Solana RPC']) {
  if(beforeMethod.includes(banned)) throw new Error('endpoint leaked on user page: '+banned);
}
if(!html.split('<details id="method"')[1].includes('GET /api/v3/onchain')) throw new Error('method endpoints missing');
console.log('refinement PASS');
// Professional menu dropdown: grouped links, dots, descriptions, backdrop, mobile sheet
for(const needle of ['id="menuBackdrop"','id="menuClose"','menu-groups','menu-group-title','menu-dot','menu-copy','menu-arrow','Explore Divergence Daily','Start here','Share &amp; learn','aria-haspopup="true"']) {
  if(!html.includes(needle)) throw new Error('missing menu '+needle);
}
if((html.match(/class="menu-link"/g)||[]).length!==10) throw new Error('menu links != 10');
for(const needle of ['.menu-panel.open','.menu-backdrop','.menu-dot','84dvh','menuPulse','prefers-reduced-motion']) {
  if(!css.includes(needle)) throw new Error('missing menu css '+needle);
}
for(const needle of ['menuBackdrop','menuClose','classList.add("open")','Escape','hashchange']) {
  if(!js.includes(needle)) throw new Error('missing menu js '+needle);
}
console.log('menu PASS');
// De-slop: flat navy, one accent, no gradient rain or glow in the final layer
const deslop=css.split('/* De-slop:')[1]||'';
for(const needle of ['--bg:#0a0f1e','--accent:#b8f23a','.glow{display:none!important}','background-image:none!important','box-shadow:none!important','.overview-card{background:transparent;border:0;border-top:2px']) {
  if(!deslop.includes(needle)) throw new Error('missing de-slop '+needle);
}
if(deslop.includes('linear-gradient')||deslop.includes('radial-gradient')) throw new Error('gradient in de-slop layer');
console.log('de-slop PASS');
// Light clean theme + menu formatting: white sections, sheet under 900px, no squeezed columns
const light=css.split('/* Light clean theme')[1]||'';
for(const needle of ['--bg:#f6f8f6','--panel:#ffffff','--accent:#2e8b00','--accent-bright:#8dc63f','.nav{background:#ffffff','.menu-panel{background:#ffffff','grid-template-columns:minmax(0,.9fr) minmax(0,1.2fr) minmax(0,.95fr)','@media(max-width:900px)','max-height:calc(100dvh - 92px)','.menu-groups{grid-template-columns:minmax(0,1fr)','.menu-copy{min-width:0']) {
  if(!light.includes(needle)) throw new Error('missing light/menu '+needle);
}
if(light.includes('linear-gradient')||light.includes('radial-gradient')) throw new Error('gradient in light layer');
console.log('light theme + menu formatting PASS');

// Token pics + brand feel: CoinGecko images, initials fallback, Solana/brand lockup
for(const needle of ['class="brand-mark"','class="sol-mark"','id="solIcon"','Coin images and market data powered by','Token images are shown from CoinGecko']) {
  if(!html.includes(needle)) throw new Error('missing brand html '+needle);
}
for(const needle of ['safeCoinImage','coin-images.coingecko.com','coinIcon','coinCell','poolIcons','token_images','include=base_token,quote_token','onerror="this.remove()"','rememberCoins']) {
  if(!js.includes(needle)) throw new Error('missing token pic js '+needle);
}
for(const needle of ['/* Token pics + brand feel */','.coin-icon','.coin-cell','.pool-icons','.token-stack','.brand-mark','.sol-mark']) {
  if(!css.includes(needle)) throw new Error('missing token pic css '+needle);
}
console.log('token pics + brand feel PASS');

// Research clear wins: market strip, searchable sortable table, sparklines, keyboard search
for(const needle of ['market-strip reveal','id="stripSol"','id="coinSearch"','press / anywhere']) if(!html.includes(needle)) throw new Error('missing strip/search '+needle);
for(const needle of ['renderMovers','sparkSVG','sparkline=true','sort-btn','coinSearch']) if(!js.includes(needle)) throw new Error('missing table js '+needle);
for(const needle of ['.market-strip','.coin-search','position:sticky']) if(!css.includes(needle)) throw new Error('missing table css '+needle);
console.log('market strip + searchable sortable table PASS');

// Full audit: formulas only in Method, receipts tables scroll, no page overflow
const methodAt=html.indexOf('id="method"');
if(html.indexOf('Score = 0.5')<methodAt) throw new Error('score formula outside Method');
if(html.includes('class="note formula"')) throw new Error('formula paragraph on user page');
if(js.includes('0.5(${c.M24')) throw new Error('receipt formula on user page');
for(const needle of ['How to read the score','<div class="scroll-x"><table><tr><th>Token</th>','Trading vs size']) {
  if(!(html+js).includes(needle)) throw new Error('missing audit fix '+needle);
}
for(const needle of ['overflow-x:clip','@media(max-width:1440px){.navlinks{display:none}}','max-height:calc(100dvh - 24px)','pre{overflow-wrap:anywhere}','.skip-link']) {
  if(!css.includes(needle)) throw new Error('missing audit css '+needle);
}
console.log('full audit PASS');
