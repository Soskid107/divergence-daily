const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'css/style.css'),'utf8');
const js=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const views=['overview','trust','act','evidence','onchain','cohorts-sec','findings','archive','brief','method'];
for(const v of views){
  if(!html.includes(`data-view="${v}"`)) throw new Error('missing view '+v);
  if(!html.includes(`href="#${v}"`)) throw new Error('missing menu link '+v);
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
