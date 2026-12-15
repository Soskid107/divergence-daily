const CG="https://api.coingecko.com/api/v3";
const RPCS=["https://solana-rpc.publicnode.com","https://api.mainnet-beta.solana.com","https://solana.drpc.org","https://rpc.ankr.com/solana"];
let RPC_OK=null;
const WRAPPED=new Set(["wbtc","cbbtc","wsol","jitosol","bnsol","fbtc","lbtc","tbtc","paxg"]);
let STATE=null, MODE="filtered", LOADING=false;
if(typeof location!=="undefined"&&new URLSearchParams(location.search).get("embed")==="1")document.body.classList.add("embed");
const COHORTS={DeFi:["jupiter-exchange-solana","raydium","orca","kamino","meteora","drift-protocol"],
DePIN:["render-token","helium","grass","geodnet","hivemapper"],
Memes:["bonk","dogwifcoin","pump-fun","pudgy-penguins","official-trump","useless-3"]};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function cohortScore(tokens,sol,altTurnovers){
 const r24=median(tokens.map(c=>ch(c,"24h")).filter(v=>v!=null))-(ch(sol,"24h")||0);
 const r7=median(tokens.map(c=>ch(c,"7d")).filter(v=>v!=null))-(ch(sol,"7d")||0);
 const breadthCount=tokens.filter(c=>(ch(c,"24h")||0)>0).length;
 const breadth=tokens.length?breadthCount/tokens.length*100:0;
 const medTurn=median(tokens.map(c=>c.market_cap?c.total_volume/c.market_cap:0));
 const q=altTurnovers.filter(t=>t<=medTurn).length/Math.max(1,altTurnovers.length);
 const M24=clamp(r24/5,-1,1),M7=clamp(r7/10,-1,1),B=(breadth-50)/50,A=2*q-1;
 return {r24,r7,breadth,breadthCount,medTurn,q,M24,M7,B,A,score:0.5*M24+0.25*M7+0.15*B+0.10*A,n:tokens.length};
}
function sinceDiff(prev,cur){
 if(!prev||!cur)return null;
 const d=(k)=>prev[k]==null||cur[k]==null?null:+(cur[k]-prev[k]).toFixed(1);
 return {fromDate:prev.date,toDate:cur.date,verdictFrom:prev.verdict,verdictTo:cur.verdict,
  g30:d("g30"),median30:d("median30"),stableShare:d("stableShare"),beat7:d("beat7"),tps:d("tps")};
}
function evidenceUrl(base,snap){
 const q=new URLSearchParams({date:snap.date,verdict:snap.verdict,g30:snap.g30,g30n:snap.g30n,
  median30:snap.median30,beat7:snap.beat7,beat7n:snap.beat7n,sol7:snap.sol7,
  stable:snap.stable,tps:snap.tps??"",n:snap.n,asof:snap.asof,source:snap.source});
 return base+"?"+q.toString()+"#/trust";
}
const THIN_POOL_USD=250000;
const isThinPool=pool=>pool!=null&&pool.reserve_usd!=null&&Number(pool.reserve_usd)<THIN_POOL_USD;
function parsePools(json){
 const rows=(json&&json.data)||[];const included={};(json&&json.included||[]).forEach(x=>included[x.id]=x.attributes||{});
 return rows.map(r=>{const a=r.attributes||{},tx=(a.transactions&&a.transactions.h24)||{};
  const traders=tx.buyers!=null||tx.sellers!=null?(Number(tx.buyers)||0)+(Number(tx.sellers)||0):null;
  const rel=r.relationships||{};const tokenImages=["base_token","quote_token"].map(k=>{const id=rel[k]&&rel[k].data&&rel[k].data.id;const at=included[id]||{};return at.image_url||at.image||null;});
  return {name:a.name||"Unknown pool",token_images:tokenImages,
   reserve_usd:a.reserve_in_usd!=null?Number(a.reserve_in_usd):null,
   volume_24h_usd:a.volume_usd&&a.volume_usd.h24!=null?Number(a.volume_usd.h24):null,
   unique_traders_24h:traders,
   price_change_24h_pct:a.price_change_percentage&&a.price_change_percentage.h24!=null?Number(a.price_change_percentage.h24):null};})
  .filter(x=>x.reserve_usd!=null||x.volume_24h_usd!=null);
}
// Sentiment poll: your feeling vs market breadth. Static site, no vote
// server, so the vote lives in localStorage for today only and no crowd
// total is ever shown or invented.
const POLL_OPTIONS={
 "super-bullish":{label:"Super bullish",score:2},
 "bullish":{label:"Bullish",score:1},
 "bearish":{label:"Bearish",score:-1},
 "cooked":{label:"We are cooked!",score:-2}};
function pollDayKey(d){const x=d||new Date();return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0");}
function parsePollVote(raw,today){
 try{const v=typeof raw==="string"?JSON.parse(raw):raw;
  if(v&&POLL_OPTIONS[v.vote]&&v.date===(today||pollDayKey()))return v.vote;}catch(e){}
 return null;}
function pollMessage(vote,breadth){
 const opt=POLL_OPTIONS[vote];if(!opt)return null;
 if(!breadth||breadth.green==null||!breadth.n)
  return {headline:"Vote saved: "+opt.label+".",
   body:"The market read is still loading. When it lands, this panel puts your feeling next to the coins themselves."};
 const green=Math.round(breadth.green),count=breadth.count,n=breadth.n;
 const median=breadth.median==null?"":", typical coin "+(breadth.median>0?"+":"")+Number(breadth.median).toFixed(1)+"%";
 const fact="Only "+count+" of "+n+" counted coins are up over 30 days ("+green+" of 100"+median+").";
 const factUp=count+" of "+n+" counted coins are up over 30 days ("+green+" of 100"+median+").";
 const weak=green<35,healthy=green>=50;
 if(opt.score>0&&weak)return {headline:"You feel bullish. The coins do not, yet.",
  body:fact+" That gap between your feeling and the breadth is the divergence this page exists to show. Busy does not mean winning."};
 if(opt.score>0&&healthy)return {headline:"You feel bullish, and breadth agrees.",
  body:factUp+" This is what a broad move looks like, not one token carrying the story."};
 if(opt.score>0)return {headline:"You feel bullish. The market is in between.",
  body:factUp+" Not weak, not broad yet. The flip line is 50 of 100 up over 30 days."};
 if(opt.score<0&&weak)return {headline:vote==="cooked"?"Cooked feeling. The coins back you up.":"You feel bearish, and breadth agrees.",
  body:fact+" Your caution matches the tape. The question now is what would change it: breadth back to 50 of 100."};
 if(opt.score<0&&healthy)return {headline:"You feel bearish. The coins disagree.",
  body:factUp+" That gap cuts the other way. Either breadth is early, or your caution is. Watch whether it holds."};
 return {headline:"You feel bearish. The market is in between.",
  body:factUp+" Not broad enough to prove you wrong, not weak enough to prove you right."};}
if(typeof module!=="undefined")module.exports={cohortScore,clamp,COHORTS,isThinPool,parsePools,THIN_POOL_USD,sinceDiff,evidenceUrl,POLL_OPTIONS,pollDayKey,parsePollVote,pollMessage};
const $=id=>document.getElementById(id);
const REDUCED=typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
let CALM=false;try{CALM=localStorage.getItem("divergence-mode")==="calm";}catch(e){}
function countUp(el,value,format,dur=1100){
 if(!el||value==null||!isFinite(value)){if(el)el.textContent=format(value);return;}
 if(el._raf)cancelAnimationFrame(el._raf);
 if(REDUCED||CALM){el.textContent=format(value);return;}
 const from=typeof el._shown==="number"?el._shown:0,t0=performance.now();
 el.classList.add("counting");
 const tick=now=>{const t=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-t,3),v=from+(value-from)*e;
  el.textContent=format(v);el._shown=v;
  if(t<1)el._raf=requestAnimationFrame(tick);else{el._shown=value;el.textContent=format(value);el.classList.remove("counting");}};
 el._raf=requestAnimationFrame(tick);
}
function growBars(root){requestAnimationFrame(()=>requestAnimationFrame(()=>{
 (root||document).querySelectorAll("[data-w]").forEach(el=>{el.style.width=el.dataset.w+"%";});}));}
function renderCoinDots(greenPct){
 const box=$("coinDots");if(!box)return;const green=Math.round(clamp(greenPct,0,100));
 box.setAttribute("aria-label",green+" of every 100 coins up over 30 days, "+(100-green)+" down");
 box.innerHTML=Array.from({length:100},(_,i)=>`<i class="${i<green?"up":"down"}" style="animation-delay:${REDUCED||CALM?0:i*9}ms"></i>`).join("");
 box.classList.remove("in");void box.offsetWidth;box.classList.add("in");
}
const fmt$=n=>n==null?"—":"$"+Number(n).toLocaleString(undefined,{maximumFractionDigits:n<1?4:2});
const fmtBig=n=>n==null?"—":"$"+(n>=1e12?(n/1e12).toFixed(2)+"T":n>=1e9?(n/1e9).toFixed(2)+"B":(n/1e6).toFixed(1)+"M");
const fmtMoney=n=>n==null?"—":n>=1e9?"$"+(n/1e9).toFixed(2)+"B":n>=1e6?"$"+(n/1e6).toFixed(2)+"M":n>=1e3?"$"+Math.round(n/1e3).toLocaleString()+"k":"$"+Number(n).toLocaleString();
const esc=t=>String(t??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeCoinImage=u=>{try{const x=new URL(u);return x.protocol==="https:"&&x.hostname==="coin-images.coingecko.com"?x.href:null;}catch(e){return null;}};
const coinInitials=c=>String((c&&(c.symbol||c.name))||"?").replace(/[^a-z0-9]/gi,"").slice(0,2).toUpperCase()||"?";
function coinIcon(c,clsName=""){const img=safeCoinImage(c&&(c.image||c.thumb||c.small||c.large));const label=esc((c&&(c.name||c.symbol))||"Coin");
 return `<span class="coin-icon ${clsName}" title="${label}"><i aria-hidden="true">${esc(coinInitials(c))}</i>${img?`<img src="${esc(img)}" alt="" width="28" height="28" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`:""}</span>`;}
const coinCell=(c,sub="")=>`<span class="coin-cell">${coinIcon(c)}<span class="coin-copy"><b>${esc(String(c.symbol||"").toUpperCase())}</b>${sub?`<small>${esc(sub)}</small>`:""}</span></span>`;
let COIN_BY_SYMBOL={};
function rememberCoins(rows){(rows||[]).forEach(c=>{if(c&&c.symbol)COIN_BY_SYMBOL[String(c.symbol).toLowerCase()]=c;});}
function poolIcons(pool){const parts=String(pool.name||"").split("/").map(x=>x.trim()).filter(Boolean).slice(0,2);
 const icons=parts.map((sym,i)=>{const known=COIN_BY_SYMBOL[sym.toLowerCase()];const img=(pool.token_images||[])[i];
  return coinIcon(known?{...known,image:known.image||img}:{symbol:sym,name:sym,image:img},"pool-icon");}).join("");
 return `<span class="pool-icons" aria-hidden="true">${icons}</span>`;}
const pct=(n,d=2)=>n==null?"—":(n>=0?"+":"")+n.toFixed(d)+"%";
const cls=n=>n>=0?"pos":"neg";
const median=a=>{const s=[...a].sort((x,y)=>x-y);if(!s.length)return null;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const ch=(c,w)=>c[`price_change_percentage_${w}_in_currency`]??(w==="24h"?c.price_change_percentage_24h:null);
const stableLike=c=>c.current_price>=0.9&&c.current_price<=1.1&&Math.abs(ch(c,"30d")||0)<3;
function headers(){const k=(window.DIVERGENCE_CONFIG||{}).COINGECKO_API_KEY;return k?{"x-cg-demo-api-key":k}:{};}
async function cg(p){const r=await fetch(CG+p,{headers:headers()});if(!r.ok)throw new Error("CoinGecko "+r.status);return r.json();}
async function rpc(m,params=[]){
 const order=RPC_OK?[RPC_OK,...RPCS.filter(u=>u!==RPC_OK)]:RPCS;
 let lastErr=null;
 for(const url of order){
  try{
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),7000);
   const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},signal:ctl.signal,body:JSON.stringify({jsonrpc:"2.0",id:1,method:m,params})});
   clearTimeout(timer);
   if(!r.ok)throw new Error("RPC "+r.status+" "+url);
   const j=await r.json();
   if(j.error)throw new Error("RPC error "+url);
   RPC_OK=url; return j.result;
  }catch(e){lastErr=e; if(RPC_OK===url)RPC_OK=null;}
 }
 throw lastErr||new Error("All Solana RPC endpoints failed");
}
function setLiveState(kind,label){const b=$("liveBadge"),t=$("statusText");if(b){b.className="live-pill is-"+kind;b.innerHTML="<i aria-hidden=\"true\"></i>"+label;}if(t)t.textContent=label;}
async function load(){
 if(LOADING)return; LOADING=true; setRefreshUI(true);
 setLiveState("loading","LIVE · loading");
 const rpcP=Promise.allSettled([rpc("getHealth"),rpc("getSlot"),rpc("getRecentPerformanceSamples",[5]),rpc("getEpochInfo"),rpc("getVoteAccounts")]);
 try{
  const [markets,trending,global,chart,cohortCoins]=await Promise.all([
   cg("/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h,7d,30d&sparkline=true"),
   cg("/search/trending"),cg("/global"),cg("/coins/solana/market_chart?vs_currency=usd&days=30&interval=daily"),
   cg("/coins/markets?vs_currency=usd&ids="+Object.values(COHORTS).flat().join(",")+"&price_change_percentage=24h,7d,30d")]);
  const r=await rpcP,v=i=>r[i].status==="fulfilled"?r[i].value:null;
  render(markets,trending,global,chart,netFrom(v),false,cohortCoins);
 }catch(e){console.warn(e);
  try{const [m,t,g,c,n]=await Promise.all(["markets100","trending","global","sol-chart","network"].map(x=>fetch(`sample/${x}-live.json`).then(r=>r.json())));
   const r=await rpcP,v=i=>r[i].status==="fulfilled"?r[i].value:null;
   const live=netFrom(v);
   render(m,t,g,c,live.tps?live:{...n,slot:n.absoluteSlot},true,m);
  }catch(_){setLiveState("cached","LIVE unavailable · retry soon");}
 } finally { LOADING=false; setRefreshUI(false); }
}

let ONCHAIN=null;
function renderPools(pools,mode,ts){
 ONCHAIN={pools,mode,ts}; if(STATE)STATE.onchain=ONCHAIN;
 const top=pools[0];
 if(top&&top.reserve_usd&&top.volume_24h_usd){
  const x=(top.volume_24h_usd/top.reserve_usd).toFixed(1);
  const hasSol=/\bSOL\b/i.test(top.name);
  $("poolPlain").textContent=`${top.name} traded ${fmtMoney(top.volume_24h_usd)} in 24h through a pool holding only ${fmtMoney(top.reserve_usd)}. That is ${x} times that pool's reserve denominator.${hasSol?"":" This top pool does not contain SOL, so it says nothing about SOL liquidity."}`;
  if($("poolCaveat"))$("poolCaveat").innerHTML=hasSol?`<b>One pool only:</b> ${esc(top.name)} contains SOL, but its reserve is still only that pool's denominator at capture time, not depth across Solana.`:`<b>Not a SOL pool claim:</b> the top trending pool, ${esc(top.name)}, does not contain SOL. It proves trading versus reserve in that one pool only, not SOL liquidity and not depth across Solana.`;
 }
 $("poolStatus").textContent=mode==="live"
  ?`Live pool read · ${ts} · Powered by CoinGecko data.`
  :`Pool snapshot from ${ts}, labelled cached. Real numbers, not live. Market and network data above still refresh live.`;
 const ratioEl=$("poolRatio");
 if(ratioEl&&top&&top.reserve_usd&&top.volume_24h_usd){
  const x=top.volume_24h_usd/top.reserve_usd;
  ratioEl.innerHTML=`<h3 class="pool-title">${poolIcons(top)}<span>${esc(top.name)}: traded vs money in the pool</span></h3>`+
   `<div class="ratio-row"><span>Money in pool</span><div class="ratio-track"><div class="ratio-fill reserve" data-w="${Math.max(2,100/x).toFixed(1)}"></div></div><b>${fmtMoney(top.reserve_usd)}</b></div>`+
   `<div class="ratio-row"><span>Traded in 24h</span><div class="ratio-track"><div class="ratio-fill volume" data-w="100"></div></div><b>${fmtMoney(top.volume_24h_usd)}</b></div>`+
   `<div class="ratio-x" id="poolRatioX">0.0×</div><p class="note">Every $1 of reserve in this one pool at capture time sat under about $${x.toFixed(1)} of 24h trading. Reserve is the denominator and can move, so recheck before acting. That is the thin-pool story in one number.</p>`;
  countUp($("poolRatioX"),x,v=>v.toFixed(1)+"× the pool, traded in 24h",1300);
 }
 $("poolTable").innerHTML="<tr><th>Pool</th><th>Money in pool</th><th>Traded in 24h</th><th>Traded ÷ pool</th><th>People trading (24h)</th><th>Price move (24h)</th><th>Read</th></tr>"+
  pools.slice(0,8).map(pool=>{const x=pool.reserve_usd&&pool.volume_24h_usd?pool.volume_24h_usd/pool.reserve_usd:null;
   return `<tr><td><span class="coin-cell">${poolIcons(pool)}<span class="coin-copy"><b>${esc(pool.name)}</b><small>Solana pool</small></span></span></td><td>${fmtMoney(pool.reserve_usd)}</td><td>${fmtMoney(pool.volume_24h_usd)}</td><td>${x?x.toFixed(1)+"×":"—"}<span class="ratio-bar"><i data-w="${x?clamp(x/40*100,3,100).toFixed(1):0}"></i></span></td><td>${pool.unique_traders_24h!=null?Number(pool.unique_traders_24h).toLocaleString():"—"}</td><td class="${pool.price_change_24h_pct==null?"":cls(pool.price_change_24h_pct)}">${pool.price_change_24h_pct==null?"—":pct(pool.price_change_24h_pct,1)}</td><td>${isThinPool(pool)?'<span class="thin-warn">⚠ Thin pool, under $250k</span>':"Deeper pool"}</td></tr>`;}).join("");
 growBars($("onchain")); renderExitPools(); if(STATE){renderTrust(); renderAct();} generate();
}
async function loadOnchain(){
 // Analyst key stays server-side. Browser attempt is public and keyless only.
 try{
  const r=await fetch(CG+"/onchain/networks/solana/trending_pools?include=base_token,quote_token");
  if(!r.ok)throw new Error("onchain "+r.status);
  const pools=parsePools(await r.json());
  if(!pools.length)throw new Error("onchain empty");
  renderPools(pools,"live",new Date().toISOString().replace("T"," ").slice(0,16)+" UTC");
 }catch(e){
  try{const snap=await fetch("sample/onchain-snapshot.json").then(r=>{if(!r.ok)throw new Error("snapshot "+r.status);return r.json();});
   renderPools(snap.pools||[],"cached",(snap.captured_at||"").replace("T"," ").replace("Z"," UTC"));
  }catch(_){const el=$("poolStatus");if(el)el.textContent="Trending pools unavailable right now. No numbers shown rather than invented ones.";}
 }
}
function setRefreshUI(busy){
 ["refreshBtn","refreshBtnTop"].forEach(id=>{const b=$(id);if(b){b.disabled=busy;b.textContent=busy?"Refreshing…":"↻ Refresh live data";}});
 if(busy){setLiveState("loading","LIVE · refreshing");if($("refreshedAt"))$("refreshedAt").textContent="Refreshing live data…";}
}
function netFrom(v){
 const samples=v(2),epoch=v(3),vote=v(4);
 let delinq=null;
 if(vote){const cur=vote.current.reduce((s,x)=>s+x.activatedStake,0),del=vote.delinquent.reduce((s,x)=>s+x.activatedStake,0);
  delinq={share:del/(cur+del)*100,current:vote.current.length,delinquent:vote.delinquent.length};}
 return {health:v(0)||"unknown",slot:v(1),
  tps:samples&&samples.length?samples.reduce((s,x)=>s+x.numNonVoteTransactions/x.samplePeriodSecs,0)/samples.length:null,
  epoch:epoch?epoch.epoch:null,epochPct:epoch?epoch.slotIndex/epoch.slotsInEpoch*100:null,delinq};
}
function analyse(markets,chart){
 const rawCap=markets.reduce((s,c)=>s+(c.market_cap||0),0);
 const stableCap=markets.filter(stableLike).reduce((s,c)=>s+(c.market_cap||0),0);
 const alts=markets.filter(c=>!stableLike(c)&&!WRAPPED.has(c.symbol.toLowerCase())&&c.symbol!=="sol");
 const solRow=markets.find(c=>c.symbol==="sol");
 const prices=(chart.prices||[]).map(p=>p[1]);
 // Lag fix: SOL comparison comes from the same markets snapshot as the alts.
 // The daily chart last point can lag that timestamp by hours, so it is only a labelled fallback.
 const chartSol7=prices.length>7?(prices.at(-1)/prices.at(-8)-1)*100:null;
 const chartSol30=prices.length>1?(prices.at(-1)/prices[0]-1)*100:null;
 const sol7=solRow&&ch(solRow,"7d")!=null?ch(solRow,"7d"):chartSol7;
 const sol30=solRow&&ch(solRow,"30d")!=null?ch(solRow,"30d"):chartSol30;
 const solSource=solRow&&ch(solRow,"7d")!=null?"same CoinGecko markets snapshot as the alts":"daily SOL chart fallback, may lag the markets snapshot";
 const win={};
 for(const w of ["24h","7d","30d"]){const vals=alts.map(c=>ch(c,w)).filter(v=>v!=null);
  const count=vals.filter(v=>v>0).length;
  win[w]={green:vals.length?count/vals.length*100:0,count,n:vals.length,missing:alts.length-vals.length,median:median(vals)};}
 const beatVals=alts.map(c=>ch(c,"7d")).filter(v=>v!=null&&sol7!=null);
 const beatCount=beatVals.filter(v=>v>sol7).length;
 const beat7=beatVals.length?beatCount/beatVals.length*100:0;
 const filtCap=alts.reduce((s,c)=>s+(c.market_cap||0),0);
 const top5=[...alts].sort((a,b)=>b.market_cap-a.market_cap).slice(0,5);
 const top5Cap=top5.reduce((s,c)=>s+c.market_cap,0);
 const conc=filtCap?top5Cap/filtCap*100:0;
 const churn=alts.map(c=>({...c,ratio:c.market_cap?c.total_volume/c.market_cap:0})).sort((a,b)=>b.ratio-a.ratio).slice(0,6);
 const stamps=markets.map(c=>Date.parse(c.last_updated)).filter(Number.isFinite).sort((x,y)=>x-y);
 const asOf=stamps.length?new Date(stamps.at(-1)).toISOString().replace("T"," ").slice(0,16)+" UTC":null;
 const medianStamp=stamps.length?stamps[Math.floor(stamps.length/2)]:null;
 const stale7d=stamps.length?stamps.filter(t=>stamps.at(-1)-t>7*864e5).length:0;
 const coverage={top:markets.length,alts:alts.length,stableLike:markets.filter(stableLike).length,
  win24:win["24h"].n,win7:win["7d"].n,win30:win["30d"].n,beatN:beatVals.length,
  stamped:stamps.length,stale7d,asOf,medianStamp};
 return {rawCap,stableCap,stableShare:rawCap?stableCap/rawCap*100:0,filteredCap:rawCap-stableCap,alts,win,sol7,sol30,solSource,beat7,beatCount,beatN:beatVals.length,conc,top5,top5Cap,churn,filtCap,coverage};
}
function verdictOf(a,net){
 const g30=a.win["30d"].green,g7=a.win["7d"].green,tps=net.tps;
 if(g30>=50&&a.beat7>=55)return["Broad risk-on","Breadth confirms the tape at both horizons."];
 if(tps&&tps>=1200&&g30<35)return["Busy chain, weak market",`Network load is real (${tps.toFixed(0)} non-vote TPS) while only ${g30.toFixed(0)}% of alts are green over 30d. Activity is not broad risk appetite.`];
 if(tps&&tps<800&&g7>=55)return["Quiet chain, hot tape","Prices run ahead of network load."];
 if(a.beat7>=55&&g30<40)return["Rotation, not recovery",`${a.beat7.toFixed(0)}% of alts beat SOL this week, but 30d breadth is still ${g30.toFixed(0)}% green. Money is rotating, not returning.`];
 if(g7<35)return["Capitulation","Breadth is washed out at every horizon."];
 return["Mixed divergence","Market and network signals disagree without a clean regime."];
}
function renderMiniDots(green){const el=$("counterDots");if(!el)return;const up=Math.round(clamp(green,0,100)/5);el.innerHTML=Array.from({length:20},(_,i)=>`<i class="${i<up?"up":"down"}"></i>`).join("");el.setAttribute("aria-label",`${Math.round(green)} of 100 coins up this week, shown as 20 dots`);}
function render(markets,trending,global,chart,net,cached,cohortCoins){
 const a=analyse(markets,chart),sol=markets.find(c=>c.symbol==="sol");
 const trend=(trending.coins||[]).slice(0,15).map(c=>c.item);
 const ts=new Date().toISOString().replace("T"," ").slice(0,16)+" UTC";
 const [verdict,why]=verdictOf(a,net);
 STATE={markets,a,sol,net,trend,cached,ts,verdict,onchain:ONCHAIN};rememberCoins(markets);rememberCoins(cohortCoins);rememberCoins(trend);if(ONCHAIN&&ONCHAIN.pools)renderPools(ONCHAIN.pools,ONCHAIN.mode,ONCHAIN.ts);const solIconEl=$("solIcon");if(solIconEl&&sol)solIconEl.innerHTML=coinIcon(sol,"sol-icon");
 $("verdict").textContent=verdict; $("verdictWhy").textContent=why;
 $("counter").textContent=`This week, ${a.win["7d"].count} of ${a.win["7d"].n} counted coins went up (${a.win["7d"].green.toFixed(0)}%), and ${a.beatCount} of ${a.beatN} did better than SOL. That is real improvement, just not enough yet to call the whole month healthy.`;
 renderMiniDots(a.win["7d"].green);
 $("flip").textContent=`The flip line is simple: at least 50 of every 100 counted coins up over 30 days, while at least 55% keep doing better than SOL this week. Full rules are in Method.`;
 if($("flipNow"))$("flipNow").textContent=`Right now: ${a.win["30d"].count} of ${a.win["30d"].n} up over 30 days (${a.win["30d"].green.toFixed(0)} of 100). The healthy line is 50 of 100.`;
 if($("flipFill"))requestAnimationFrame(()=>$("flipFill").style.width=clamp(a.win["30d"].green,0,100)+"%");
 countUp($("breadthBig"),a.win["30d"].green,v=>v.toFixed(0)+"% green · 30d"); renderCoinDots(a.win["30d"].green);
 $("breadthPlain").textContent=`Only ${a.win["30d"].count} of ${a.win["30d"].n} counted coins went up in 30 days (${a.win["30d"].green.toFixed(0)}%, scaled to the 100 dots). The typical coin moved ${pct(a.win["30d"].median,1)}.`; $("breadthInsight").innerHTML=`Median alt ${pct(a.win["30d"].median,1)} over 30d (n=${a.win["30d"].n}). Breadth 24h ${a.win["24h"].count}/${a.win["24h"].n} · 7d ${a.win["7d"].count}/${a.win["7d"].n} · 30d ${a.win["30d"].count}/${a.win["30d"].n}. Beat SOL 7d: ${a.beatCount}/${a.beatN} (${a.beat7.toFixed(1)}%), SOL from the ${a.solSource}.`;
 countUp($("concBig"),a.conc,v=>"Top 5 = "+v.toFixed(0)+"% of filtered alt cap");
 $("concInsight").innerHTML=`<span class="top5-icons">${a.top5.map(c=>coinIcon(c)).join("")}</span>${a.top5.map(c=>c.symbol.toUpperCase()).join(", ")} hold ${fmtBig(a.top5Cap)} of the ${fmtBig(a.filtCap)} filtered alt cap denominator (n=${a.alts.length}, SOL and stable-like excluded). Breadth without these five is the long tail story.`;
 if(net.tps)countUp($("netBig"),net.tps,v=>Math.round(v).toLocaleString()+" TPS non-vote");else $("netBig").textContent="TPS unavailable";
 $("netInsight").innerHTML=`Health ${net.health} · slot ${net.slot?Number(net.slot).toLocaleString():"—"} · epoch ${net.epoch??"—"} (${net.epochPct?net.epochPct.toFixed(1)+"% through":"—"})`+
  (net.delinq?` · delinquent stake ${net.delinq.share.toFixed(2)}% (${net.delinq.delinquent} of ${net.delinq.current+net.delinq.delinquent} validators)`:"")+
  `. Non-vote TPS includes failed transactions.`;
 countUp($("mirageBig"),a.stableShare,v=>v.toFixed(0)+"% stablecoin mirage");
 $("mirage").innerHTML=`${fmtBig(a.stableCap)} of the ${fmtBig(a.rawCap)} raw top-${markets.length} category cap denominator is stable-like. Remainder after removing stable-like: <b>${fmtBig(a.filteredCap)}</b>, and that remainder still includes SOL and wrapped tokens, so it is not the filtered alt cap (${fmtBig(a.filtCap)}, n=${a.alts.length}). Toggle below changes the table and cap card.`;
 // Attention vs tradability
 const volRank={};[...a.alts].sort((x,y)=>y.total_volume-x.total_volume).forEach((c,i)=>volRank[c.symbol.toLowerCase()]=i+1);
 const att=trend.map((t,i)=>{const c=a.alts.find(x=>x.symbol.toLowerCase()===t.symbol.toLowerCase());
   return {sym:t.symbol,trendRank:i+1,volRank:c?volRank[t.symbol.toLowerCase()]:null,turn:c&&c.market_cap?c.total_volume/c.market_cap:null};})
  .filter(x=>x.volRank);
 $("attBig").textContent=att.length?`${att[0].sym} attention #${att[0].trendRank}, volume #${att[0].volRank} in universe`:"No overlap today";
 $("attInsight").textContent="Trending search rank against volume rank inside the filtered universe. High attention, weak tradability is a warning. High turnover, low attention is where rotation hides.";
 $("attTable").innerHTML="<tr><th>Coin</th><th>Trend rank</th><th>Volume rank</th><th>Turnover</th><th>Read</th></tr>"+
  att.slice(0,6).map(x=>`<tr><td>${coinCell(COIN_BY_SYMBOL[String(x.sym).toLowerCase()]||{symbol:x.sym,name:x.sym})}</td><td>${x.trendRank}</td><td>${x.volRank}</td><td>${x.turn?x.turn.toFixed(3):"—"}</td><td>${x.volRank>x.trendRank+10?"attention ahead of tradability":x.turn>0.25?"tradable churn":"aligned"}</td></tr>`).join("");
 countUp($("solPrice"),sol.current_price,v=>fmt$(v));
 $("solChange").innerHTML=`<span class="${cls(ch(sol,"24h")||0)}">${pct(ch(sol,"24h"))} 24h</span> · 7d ${pct(a.sol7,1)} · 30d ${pct(a.sol30,1)} · SOL change source: ${a.solSource}`;
 countUp($("ecoCap"),MODE==="filtered"?a.filtCap:a.rawCap,v=>fmtBig(v));
 $("ecoCapSub").textContent=MODE==="filtered"?`filtered alt cap denominator, n=${a.alts.length}, SOL and stable-like excluded`:`raw top-${markets.length} category cap denominator, stable-like included, misleading by design`;
 if(net.epoch!=null)countUp($("epoch"),net.epoch,v=>Math.round(v).toLocaleString());else $("epoch").textContent="—";
 $("epochSub").textContent=net.epochPct?net.epochPct.toFixed(1)+"% through epoch":"—";
 const gd=global.data||{};
 countUp($("globalMcap"),gd.total_market_cap&&gd.total_market_cap.usd,v=>fmtBig(v));
 $("globalSub").innerHTML=`<span class="${cls(gd.market_cap_change_percentage_24h_usd||0)}">${pct(gd.market_cap_change_percentage_24h_usd)} 24h</span> · BTC dom ${gd.market_cap_percentage?gd.market_cap_percentage.btc.toFixed(1)+"%":"—"}`;
 if($("stripSol")){$("stripSol").textContent=fmt$(sol.current_price);$("stripSolSub").innerHTML=`<span class="${cls(ch(sol,"24h")||0)}">${pct(ch(sol,"24h"))} 24h</span>`;$("stripTps").textContent=net.tps?Math.round(net.tps).toLocaleString():"—";$("stripBreadth").textContent=a.win["30d"].count+" of "+a.win["30d"].n;$("stripBreadthSub").textContent=a.win["30d"].green.toFixed(0)+"% up · typical "+pct(a.win["30d"].median,1);$("stripStable").textContent=a.stableShare.toFixed(0)+"%";$("stripGlobal").textContent=fmtBig(gd.total_market_cap&&gd.total_market_cap.usd);$("stripGlobalSub").innerHTML=`<span class="${cls(gd.market_cap_change_percentage_24h_usd||0)}">${pct(gd.market_cap_change_percentage_24h_usd)} 24h</span>`;}
 $("churnTable").innerHTML="<tr><th>Coin</th><th>Vol/Mcap</th><th>24h</th><th>Read</th></tr>"+
  a.churn.map(c=>`<tr><td>${coinCell(c,c.name)}</td><td>${c.ratio.toFixed(3)}</td><td class="${cls(ch(c,"24h")||0)}">${pct(ch(c,"24h"))}</td><td>${c.ratio>0.25?(ch(c,"24h")>1?"momentum":"distribution"):"normal"}</td></tr>`).join("");
 $("trending").innerHTML=trend.slice(0,10).map(c=>`<span class="chip coin-chip">${coinIcon(c,"chip-icon")}<span>#${c.market_cap_rank||"—"} ${esc(c.symbol)}</span></span>`).join("");
 STATE.moverCoins=MODE==="filtered"?a.alts:markets; STATE.moversN=markets.length; renderMovers();
 document.querySelectorAll(".meta").forEach(el=>el.textContent=
  `Denominators: ${a.alts.length} filtered alts of top ${markets.length}; breadth n 24h=${a.win["24h"].n}, 7d=${a.win["7d"].n}, 30d=${a.win["30d"].n} · filter: stable-like $0.90–$1.10 and |30d| < 3%, wrapped/LST excluded, SOL excluded for breadth · market as-of ${a.coverage.asOf||ts} · ${cached?"cached sample, fetched":"live, fetched"} ${ts} · Powered by CoinGecko data · Solana network`);
 document.querySelectorAll(".skeleton-text,.big.skeleton").forEach(e=>e.classList.remove("skeleton-text","skeleton")); const setBar=(id,v)=>{const el=$(id);if(el)requestAnimationFrame(()=>el.style.width=clamp(v,0,100)+"%");}; setBar("breadthBar",a.win["30d"].green); setBar("concBar",a.conc); setBar("netBar",net.tps?net.tps/30:0); setBar("epochBar",net.epochPct||0);
 setLiveState(cached?"cached":"live",cached?"CACHED · labelled sample":"LIVE · updated just now");
 $("updated").textContent="Updated "+ts+".";
 if($("refreshedAt"))$("refreshedAt").textContent=(cached?"Cached sample shown":"Live data refreshed")+" · "+ts+" · next refresh in 3 minutes";


 // Cohorts, flags, receipts (Luna score + Claude flags)
 const byId={};(cohortCoins||markets).forEach(c=>byId[c.id]=c);markets.forEach(c=>byId[c.id]=byId[c.id]||c);
 const altTurn=a.alts.map(c=>c.market_cap?c.total_volume/c.market_cap:0);
 const cohortRows=Object.entries(COHORTS).map(([name,ids])=>{
  const tokens=ids.map(id=>byId[id]).filter(Boolean);
  return {name,tokens,...cohortScore(tokens,sol,altTurn)};}).sort((x,y)=>y.score-x.score);
 const leader=cohortRows[0], confirmed=leader.breadth>=60;
 $("cohorts").innerHTML="<tr><th>Group</th><th>Tokens</th><th>Counted</th><th>Today vs SOL</th><th>Week vs SOL</th><th>Coins up today</th><th>Trading activity</th><th>Score</th><th>Status</th></tr>"+
  cohortRows.map((c,i)=>`<tr><td><b>${c.name}</b></td><td><span class="token-stack">${c.tokens.map(t=>coinIcon(t,"stack-icon")).join("")}</span><small class="token-symbols">${c.tokens.map(t=>esc(t.symbol.toUpperCase())).join(" · ")}</small></td><td>${c.n}/${COHORTS[c.name].length}</td><td class="${cls(c.r24)}">${pct(c.r24,1)}</td><td class="${cls(c.r7)}">${pct(c.r7,1)}</td><td>${c.breadthCount}/${c.n} (${c.breadth.toFixed(0)}%)</td><td>${c.q.toFixed(2)}</td><td><b>${c.score.toFixed(3)}</b><span class="scorebar"><i data-w="${clamp((c.score+1)/2*100,2,100).toFixed(1)}"></i></span></td><td>${i===0?(confirmed?"confirmed leader":"leader, unconfirmed (breadth under 60%)"):""}</td></tr>`).join("");
 const flags=[];
 cohortRows.forEach(c=>{if(c.q>=0.8&&Math.abs(c.r24)<1)flags.push("VOLUME_LEADS_PRICE · "+c.name);
  const vol=c.tokens.reduce((x,t)=>x+t.total_volume,0),topV=Math.max(...c.tokens.map(t=>t.total_volume));
  if(vol&&topV/vol>0.6&&c.breadth<50)flags.push("ONE_TOKEN_RALLY · "+c.name);});
 if(a.win["30d"].green<30)flags.push("BREADTH_COLLAPSE · 30d green "+a.win["30d"].green.toFixed(0)+"%");
 if(a.beat7>=55&&a.win["7d"].green>=50)flags.push("BROAD_ROTATION_IN · beat SOL 7d "+a.beat7.toFixed(0)+"%");
 $("flags").innerHTML=flags.length?flags.map(f=>`<span class="chip">${f}</span>`).join(""):'<span class="chip">No divergence flags</span>';
 $("receipts").innerHTML=cohortRows.map(c=>`<h3>${c.name} · score ${c.score.toFixed(3)}</h3><p class="note">Every counted token behind this group score. Trading vs size compares daily trading with the coin total value; higher means busier trading.</p>`+
  '<div class="scroll-x"><table><tr><th>Token</th><th>24h</th><th>7d</th><th>Trading vs size</th></tr>'+
  c.tokens.map(t=>`<tr><td>${coinCell(t,t.name)}</td><td>${pct(ch(t,"24h"))}</td><td>${pct(ch(t,"7d"))}</td><td>${t.market_cap?(t.total_volume/t.market_cap).toFixed(3):"—"}</td></tr>`).join("")+"</table></div>").join("");
 growBars($("cohorts-sec")); STATE.cohorts=cohortRows;STATE.flags=flags;STATE.leader=leader.name;STATE.confirmed=confirmed;
 // Since last visit + stale state
 try{const prev=JSON.parse(localStorage.getItem("divergence-daily")||"null");
  $("lastVisit").textContent=prev?`Since your last visit (${prev.ts}): verdict ${prev.verdict} → ${verdict}, 30d breadth ${prev.g30}% → ${a.win["30d"].green.toFixed(0)}%, TPS ${prev.tps??"—"} → ${net.tps?net.tps.toFixed(0):"—"}. Stored locally only.`:"First visit stored locally. Next visit shows the diff.";
  localStorage.setItem("divergence-daily",JSON.stringify({ts,g30:a.win["30d"].green.toFixed(0),tps:net.tps?net.tps.toFixed(0):null,verdict}));
 }catch(e){}
 renderTrust(); drawShare(); renderAct();
 drawHist(a); generate(); updateEmbed(); saveArchiveEntry(a,net,verdict,ts,cached); renderPoll();
}

function ageText(ms){
 if(ms==null||!isFinite(ms))return "unknown age";
 const m=Math.max(0,Math.round(ms/60000));
 return m<60?m+" min old":m<2880?(m/60).toFixed(1)+" hours old":(m/1440).toFixed(1)+" days old";
}
function currentSnapshot(){
 if(!STATE)return null;const a=STATE.a;
 return {date:STATE.ts.slice(0,10),verdict:STATE.verdict,g30:a.win["30d"].count,g30n:a.win["30d"].n,
  median30:+a.win["30d"].median.toFixed(1),beat7:a.beatCount,beat7n:a.beatN,sol7:+a.sol7.toFixed(1),
  stable:+a.stableShare.toFixed(1),tps:STATE.net.tps?Math.round(STATE.net.tps):"",n:a.alts.length,
  asof:a.coverage.asOf||STATE.ts,source:STATE.cached?"cached sample":"live"};
}
function renderTrust(){
 if(!STATE||!$("sinceYesterday"))return;
 const a=STATE.a,net=STATE.net,today=STATE.ts.slice(0,10);
 const cur={date:today,verdict:STATE.verdict,g30:+a.win["30d"].green.toFixed(1),
  median30:+a.win["30d"].median.toFixed(1),stableShare:+a.stableShare.toFixed(1),
  beat7:+a.beat7.toFixed(1),tps:net.tps?Math.round(net.tps):null};
 const prior=[SAMPLE_ARCHIVE,...archiveHistory()].filter(e=>e.date<today)
  .sort((x,y)=>y.date.localeCompare(x.date)||String(y.ts).localeCompare(String(x.ts)))[0];
 const d=sinceDiff(prior,cur);
 const cell=(k,v)=>`<div class="diff-stat"><span>${k}</span><b>${v}</b></div>`;
 const pp=v=>v==null?"—":(v>0?"+":"")+v.toFixed(1)+" pp";
 $("sinceYesterday").innerHTML=d?
  cell("Verdict",`${esc(d.verdictFrom)} → ${esc(d.verdictTo)}`)+
  cell("Coins up, 30 days",`${prior.g30}% → ${cur.g30}% (${pp(d.g30)})`)+
  cell("Typical coin, 30 days",`${pct(prior.median30,1)} → ${pct(cur.median30,1)} (${pp(d.median30)})`)+
  cell("Beat SOL, 7 days",`${prior.beat7}% → ${cur.beat7}% (${pp(d.beat7)})`)+
  cell("Digital-dollar share",`${prior.stableShare}% → ${cur.stableShare}% (${pp(d.stableShare)})`)+
  cell("Network speed",prior.tps&&cur.tps?`${prior.tps.toLocaleString()} → ${cur.tps.toLocaleString()} TPS (${d.tps>0?"+":""}${d.tps})`:"TPS baseline building")+
  `<p class="note">Compared with ${prior.date} (${esc(prior.source)}). Today's snapshot is saved in this browser for tomorrow's diff. Percentages use the denominators in the checklist below.</p>`
 :`<p class="note"><b>Baseline day.</b> No earlier dated snapshot is saved in this browser yet, so there is no honest since-yesterday diff to show. Today's ${today} read is saved locally and tomorrow this panel shows the change. Nothing is backfilled or invented.</p>`;
 const fetched=Date.parse(STATE.ts.replace(" UTC","Z").replace(" ","T"));
 const medianAge=a.coverage.medianStamp?fetched-a.coverage.medianStamp:null;
 const cohortPresent=(STATE.cohorts||[]).reduce((x,c)=>x+c.n,0);
 const cohortPinned=Object.values(COHORTS).flat().length;
 const pool=ONCHAIN&&ONCHAIN.pools&&ONCHAIN.pools[0];
 $("freshnessList").innerHTML=[
  `<b>Market source:</b> ${STATE.cached?"labelled cached sample":"live CoinGecko read"}, fetched ${STATE.ts}; newest coin update ${a.coverage.asOf||"unknown"}, median coin update ${ageText(medianAge)} at fetch.`,
  `<b>Coverage:</b> top ${a.coverage.top} category coins → ${a.coverage.alts} filtered alts. Change denominators: 24h n=${a.coverage.win24}, 7d n=${a.coverage.win7}, 30d n=${a.coverage.win30}; beat-SOL n=${a.coverage.beatN}.`,
  `<b>Stale rows:</b> ${a.coverage.stale7d} of ${a.coverage.stamped} stamped coins were over 7 days behind the newest coin update. They stay in the denominator and are flagged here, not silently dropped.`,
  `<b>Coin groups:</b> ${cohortPresent} of ${cohortPinned} pinned cohort tokens returned. Trending overlap uses ${STATE.trend.length} trending coins.`,
  `<b>Network:</b> Solana health ${esc(net.health)}, slot ${net.slot?Number(net.slot).toLocaleString():"—"}, ${net.tps?Math.round(net.tps).toLocaleString()+" non-vote TPS":"TPS unavailable"} (includes failed transactions).`,
  `<b>Pools:</b> ${ONCHAIN?`${ONCHAIN.mode} pool read, ${ONCHAIN.pools.length} pools, ${esc(ONCHAIN.ts)}`:"pools still loading"}.`
 ].map(x=>`<li>${x}</li>`).join("");
 $("evidenceChecklist").innerHTML=[
  `✓ <b>Verdict dated:</b> ${esc(STATE.verdict)}, market as-of ${a.coverage.asOf||STATE.ts}, source ${STATE.cached?"cached sample, labelled":"live"}.`,
  `✓ <b>Breadth denominator:</b> ${a.win["30d"].count} up of ${a.win["30d"].n} counted filtered alts in 30 days, median ${pct(a.win["30d"].median,1)}.`,
  `✓ <b>SOL lag check:</b> beat-SOL is ${a.beatCount} of ${a.beatN}; SOL 7d ${pct(a.sol7,1)} comes from the ${a.solSource}.`,
  `✓ <b>Concentration denominator:</b> top 5 hold ${fmtBig(a.top5Cap)} of ${fmtBig(a.filtCap)} filtered alt cap (n=${a.alts.length}).`,
  `✓ <b>Mirage denominator:</b> stable-like ${fmtBig(a.stableCap)} of ${fmtBig(a.rawCap)} raw top-${a.coverage.top} cap; remainder still includes SOL and wrapped.`,
  pool?`✓ <b>Pool scope:</b> ${esc(pool.name)} ratio uses that pool's ${fmtMoney(pool.reserve_usd)} reserve denominator${/\bSOL\b/i.test(pool.name)?"":"; it is not a SOL pool and not a SOL liquidity claim"}.`:`⚠ <b>Pool scope:</b> pools not loaded yet, do not quote a pool ratio until this line fills in.`,
  `✓ <b>Counter-evidence and flip rule</b> are shown with the verdict. Computed editorial signal, not a CoinGecko rating, not financial advice.`
 ].map(x=>`<li>${x}</li>`).join("");
 const snap=currentSnapshot();
 if(snap&&$("evidenceLink")){
  const base=location.protocol.startsWith("http")?location.origin+location.pathname:"index.html";
  $("evidenceLink").value=evidenceUrl(base,snap);
 }
}
function showSharedEvidence(){
 const el=$("sharedEvidence");if(!el)return;
 const q=new URLSearchParams(location.search);
 if(!q.get("date")||!q.get("verdict"))return;
 el.hidden=false;
 el.innerHTML=`<b>Shared dated evidence, ${esc(q.get("date"))}:</b> ${esc(q.get("verdict"))}. `+
  `Coins up in 30 days ${esc(q.get("g30")||"—")} of ${esc(q.get("g30n")||"—")}, typical coin ${esc(q.get("median30")||"—")}%, `+
  `beat SOL ${esc(q.get("beat7")||"—")} of ${esc(q.get("beat7n")||"—")} (SOL 7d ${esc(q.get("sol7")||"—")}%), `+
  `digital-dollar share ${esc(q.get("stable")||"—")}%, network ${esc(q.get("tps")||"—")} TPS, n=${esc(q.get("n")||"—")} filtered alts. `+
  `Market as-of ${esc(q.get("asof")||"unknown")}, source ${esc(q.get("source")||"unknown")}. `+
  `That is the snapshot behind the shared claim. The current read loads below it, so you can see what changed. Powered by CoinGecko data · Solana network. Not financial advice.`;
}
function applyMode(){
 document.body.classList.toggle("calm",CALM);
 const plain=$("modePlain"),calm=$("modeCalm");
 if(plain)plain.setAttribute("aria-pressed",String(!CALM));
 if(calm)calm.setAttribute("aria-pressed",String(CALM));
 if($("modeNote"))$("modeNote").textContent=CALM?
  "Calm view on: same numbers, no motion, softer contrast. No hype, no countdown pressure.":
  "Plain words on. Same numbers either way.";
 try{localStorage.setItem("divergence-mode",CALM?"calm":"plain");}catch(e){}
}
const SAMPLE_ARCHIVE={id:"sample-2026-12-14",date:"2026-12-14",ts:"2026-12-14 14:18 UTC",source:"Built-in sample (sample/sample-output.json)",
 verdict:"Rotation, not recovery",g30:25.4,median30:-20.63,stableShare:77.6,beat7:89.6,tps:null,leader:"—",n:67,flags:[]};
function archiveHistory(){try{return JSON.parse(localStorage.getItem("divergence-history-v1")||"[]");}catch(e){return[];}}
function saveArchiveEntry(a,net,verdict,ts,cached){
 const entry={id:"mine-"+ts.slice(0,10),date:ts.slice(0,10),ts,source:cached?"Your visit · cached sample":"Your visit · live",
  verdict,g30:+a.win["30d"].green.toFixed(1),median30:+a.win["30d"].median.toFixed(2),
  stableShare:+a.stableShare.toFixed(1),beat7:+a.beat7.toFixed(1),
  tps:net.tps?Math.round(net.tps):null,leader:STATE.leader||"—",n:a.alts.length,g30Count:a.win["30d"].count,g30N:a.win["30d"].n,beatCount:a.beatCount,beatN:a.beatN,flags:STATE.flags||[]};
 try{const hist=archiveHistory().filter(x=>x.date!==entry.date);hist.push(entry);
  localStorage.setItem("divergence-history-v1",JSON.stringify(hist.slice(-30)));}catch(e){}
 renderArchive(entry.id);
}
function renderArchive(selectId){
 const sel=$("archiveSelect");if(!sel)return;
 const all=[SAMPLE_ARCHIVE,...archiveHistory()].sort((x,y)=>y.date.localeCompare(x.date)||y.ts.localeCompare(x.ts));
 const wanted=selectId||sel.value;
 sel.innerHTML=all.map(e=>`<option value="${e.id}">${e.date} · ${e.verdict} · ${e.source.includes("sample")&&e.id.startsWith("sample")?"sample":"yours"}</option>`).join("");
 sel.value=all.some(e=>e.id===wanted)?wanted:all[0].id;
 showArchive(all.find(e=>e.id===sel.value)||all[0]);
}
function showArchive(e){
 if(!e||!$("archiveView"))return;
 const row=(k,v)=>`<div class="archive-stat"><span>${k}</span><b>${v}</b></div>`;
 $("archiveView").innerHTML=`<p class="note">${e.source} · ${e.ts}</p><div class="archive-verdict">${e.verdict}</div>`+
  `<div class="archive-grid">${row("Coins up in 30 days",e.g30+"%")}${row("Typical coin, 30 days",pct(e.median30,1))}`+
  `${row("Digital-dollar share",e.stableShare+"%")}${row("Beat SOL this week",e.beat7+"%")}`+
  `${row("Network speed",e.tps?e.tps.toLocaleString()+" TPS non-vote":"not in sample")}${row("Leading coin group",e.leader)}`+
  `${row("Coins counted","n="+e.n)}${row("Flags",e.flags&&e.flags.length?e.flags.join(" · "):"none")}</div>`+
  `<p class="note">Computed score and verdict, not a CoinGecko field. Not financial advice.</p>`;
}
function updateEmbed(){
 const el=$("embedCode");if(!el)return;
 const base=location.protocol.startsWith("http")?location.origin+location.pathname:"index.html";
 const title=STATE?`Divergence Daily: ${STATE.verdict}`:"Divergence Daily share card";
 el.value=`<iframe src="${base}?embed=1" width="820" height="560" style="border:0;max-width:100%" loading="lazy" title="${title}"></iframe>\n<p>Data powered by <a href="https://www.coingecko.com">CoinGecko</a> · Solana network · Computed verdict, not financial advice.</p>`;
}
function drawHist(a){
 const cv=$("hist"),ctx=cv.getContext("2d"),vals=a.alts.map(c=>ch(c,"30d")).filter(v=>v!=null);
 const bins=[[-100,-60],[-60,-40],[-40,-25],[-25,-10],[-10,0],[0,10],[10,25],[25,1000]];
 const counts=bins.map(([lo,hi])=>vals.filter(v=>v>=lo&&v<hi).length);
 const max=Math.max(...counts),bw=cv.width/bins.length,base=310;
 $("chartTitle").textContent=`Only ${a.win["30d"].green.toFixed(0)}% of filtered alts are green over 30d, median ${pct(a.win["30d"].median,1)}`;
 const t0=performance.now();
 (function frame(now){const p=REDUCED||CALM?1:Math.min(1,(now-t0)/1100);
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.strokeStyle="#1b2440";ctx.lineWidth=1;ctx.font="13px system-ui";ctx.fillStyle="#66769a";
  for(let g=0;g<=4;g++){const y=base-g*62;ctx.beginPath();ctx.moveTo(10,y);ctx.lineTo(cv.width-10,y);ctx.stroke();}
  bins.forEach(([lo,hi],i)=>{const bp=clamp(p*1.45-i*0.06,0,1),e=1-Math.pow(1-bp,3),h=counts[i]/max*248*e,x=i*bw+22,w=bw-44;
   ctx.fillStyle=hi<=0?"#ff5c7a":"#14f195";ctx.beginPath();ctx.roundRect(x,base-h,w,h,[8,8,0,0]);ctx.fill();
   ctx.fillStyle="#f2f5fc";ctx.font="bold 17px system-ui";ctx.textAlign="center";ctx.fillText(counts[i],x+w/2,base-h-12);
   ctx.fillStyle="#93a2c0";ctx.font="14px system-ui";ctx.fillText(hi>100?lo+"%+":lo+" to "+hi+"%",x+w/2,base+28);});
  vals.forEach((v,i)=>{const bi=bins.findIndex(([lo,hi])=>v>=lo&&v<hi);if(bi<0)return;
   const bp=clamp(p*1.45-bi*0.06,0,1);if(bp<=0)return;
   const jx=((i*37)%70)/70,jy=((i*53)%100)/100;
   ctx.globalAlpha=bp*0.85;ctx.fillStyle=v>=0?"#14f195":"#ff5c7a";
   ctx.beginPath();ctx.arc(bi*bw+30+jx*(bw-60),base-14-jy*counts[bi]/max*220*bp,3.2,0,7);ctx.fill();ctx.globalAlpha=1;});
  ctx.strokeStyle="#f2f5fc";ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(5*bw,36);ctx.lineTo(5*bw,base);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle="#f2f5fc";ctx.font="bold 14px system-ui";ctx.textAlign="left";ctx.fillText("0% →",5*bw+10,30);
  if(p<1)requestAnimationFrame(frame);})(t0);
}
function drawShare(){
 if(!STATE)return;const cv=$("share"),x=cv.getContext("2d"),a=STATE.a,net=STATE.net;
 x.fillStyle="#0b0e17";x.fillRect(0,0,1200,630);x.fillStyle="#14f195";x.font="bold 54px system-ui";
 x.fillText("● Divergence Daily",60,90);x.fillStyle="#e8ecf6";x.font="bold 72px system-ui";
 x.fillRect(60,118,120,6); let vs=76;x.font="bold "+vs+"px system-ui";while(x.measureText(STATE.verdict).width>1080&&vs>34){vs-=4;x.font="bold "+vs+"px system-ui";} x.fillText(STATE.verdict,60,215);x.font="34px system-ui";x.fillStyle="#9aa7c2";
 x.fillText(`30d breadth ${a.win["30d"].green.toFixed(0)}% green · median ${pct(a.win["30d"].median,1)} · n=${a.alts.length}`,60,290);
 x.fillText(`Stablecoin mirage ${a.stableShare.toFixed(0)}% of raw cap · top5 concentration ${a.conc.toFixed(0)}%`,60,350);
 let nl=`Network ${net.tps?net.tps.toFixed(0)+" TPS non-vote":"TPS n/a"} · epoch ${net.epoch??"—"} · leader ${STATE.leader||"—"}${STATE.confirmed?" confirmed":" unconfirmed"}`; let ns=34;x.font=ns+"px system-ui";while(x.measureText(nl).width>1080&&ns>20){ns-=2;x.font=ns+"px system-ui";} x.fillText(nl,60,410);
 x.font="26px system-ui";const flagLines=(STATE.flags&&STATE.flags.length?STATE.flags.slice(0,2):["No divergence flags"]);flagLines.forEach((f,i)=>{let size=26;x.font=size+"px system-ui";while(x.measureText(f).width>1080&&size>16){size-=2;x.font=size+"px system-ui";}x.fillText(f,60,462+i*36);});
 x.font="26px system-ui";x.fillText(`Powered by CoinGecko data · Solana network · ${STATE.ts} · Not financial advice`,60,560);
}
function generate(){
 if(!STATE)return;const s=STATE,a=s.a,net=s.net;
 const script=`Divergence brief. Verdict: ${s.verdict}. ${$("verdictWhy").textContent} Evidence: ${a.win["30d"].count} of ${a.win["30d"].n} filtered alts green over thirty days (${a.win["30d"].green.toFixed(0)} percent), median ${pct(a.win["30d"].median,1)}. ${a.beatCount} of ${a.beatN} beat SOL over seven days, with SOL taken from the ${a.solSource}. Concentration: top five filtered alts hold ${a.conc.toFixed(0)} percent of the ${fmtBig(a.filtCap)} filtered alt cap denominator. Network: ${net.tps?net.tps.toFixed(0)+" non-vote TPS":"TPS unavailable"}, epoch ${net.epoch??"unknown"}. Second finding, the stablecoin mirage: ${a.stableShare.toFixed(0)} percent of the ${fmtBig(a.rawCap)} raw top-${a.coverage.top} category cap denominator is stable-like, and the remainder still includes SOL and wrapped tokens. ${ONCHAIN&&ONCHAIN.pools&&ONCHAIN.pools[0]?`Onchain, ${ONCHAIN.pools[0].name} traded ${fmtMoney(ONCHAIN.pools[0].volume_24h_usd)} in 24h through a ${fmtMoney(ONCHAIN.pools[0].reserve_usd)} pool${isThinPool(ONCHAIN.pools[0])?', a thin pool under our 250k warning line':''}. That ratio uses that one pool's reserve denominator${/\bSOL\b/i.test(ONCHAIN.pools[0].name)?"":" and that pool does not contain SOL, so it is not a SOL liquidity claim"}. `:''}Counter-evidence and flip thresholds are on the page. Powered by CoinGecko data · Solana network. Not financial advice.`;
 const thread=[`1/ Divergence: ${s.verdict}. Market vs network, joined. 🧵`,
 `2/ Breadth: ${a.win["30d"].count}/${a.win["30d"].n} filtered alts green 30d (${a.win["30d"].green.toFixed(0)}%), median ${pct(a.win["30d"].median,1)}. Beat SOL 7d: ${a.beatCount}/${a.beatN}, SOL from the same markets snapshot.`,
 `3/ Concentration: top 5 = ${a.conc.toFixed(0)}% of ${fmtBig(a.filtCap)} filtered alt cap. Mirage: ${a.stableShare.toFixed(0)}% of ${fmtBig(a.rawCap)} raw top-${a.coverage.top} cap is stable-like; remainder still includes SOL/wrapped.`,
 `4/ Network: ${net.tps?net.tps.toFixed(0)+" TPS non-vote":"TPS n/a"}, epoch ${net.epoch??"—"}${net.delinq?`, delinquent stake ${net.delinq.share.toFixed(2)}%`:""}.`,
 `5/ What flips it is published in the app, with counts, denominators, filter, and market as-of ${a.coverage.asOf||s.ts}. Dated evidence: ${$("evidenceLink")?$("evidenceLink").value:"in the app"}. Data: @coingecko · Solana network. NFA.`].join("\n\n");
 $("script").textContent=script;$("thread").textContent=thread;
}
$("refreshBtn").onclick=()=>{load();loadOnchain();}; $("refreshBtnTop").onclick=()=>{load();loadOnchain();};
$("copyEmbed").onclick=async()=>{const el=$("embedCode");el.select();
 try{await navigator.clipboard.writeText(el.value);$("copyEmbedMsg").textContent="Copied. Paste it into your page.";}
 catch(e){document.execCommand("copy");$("copyEmbedMsg").textContent="Copied. Paste it into your page.";}};
$("archiveSelect").onchange=e=>{const all=[SAMPLE_ARCHIVE,...archiveHistory()];showArchive(all.find(x=>x.id===e.target.value));};
$("archiveClear").onclick=()=>{try{localStorage.removeItem("divergence-history-v1");}catch(e){} renderArchive(SAMPLE_ARCHIVE.id);};
renderArchive(); updateEmbed();
$("shareBtn").onclick=()=>{const l=document.createElement("a");l.href=$("share").toDataURL("image/png");l.download="divergence-daily-share-"+(STATE?STATE.ts.slice(0,10):"undated")+".png";l.click();};
$("snapBtn").onclick=()=>{if(!STATE)return;const snap={app:"Divergence Daily",ts:STATE.ts,verdict:STATE.verdict,flags:STATE.flags,
 n_alts:STATE.a.alts.length,coverage:STATE.a.coverage,stable_share_pct:+STATE.a.stableShare.toFixed(1),stable_denominator_raw_cap_usd:STATE.a.rawCap,filtered_alt_cap_denominator_usd:STATE.a.filtCap,breadth:STATE.a.win,beat_sol_7d_pct:+STATE.a.beat7.toFixed(1),beat_sol_count:STATE.a.beatCount,beat_sol_denominator:STATE.a.beatN,sol_7d_pct:+STATE.a.sol7.toFixed(2),sol_source:STATE.a.solSource,evidence_link:$("evidenceLink")?$("evidenceLink").value:null,
 concentration_top5_pct:+STATE.a.conc.toFixed(1),network:STATE.net,
 cohorts:STATE.cohorts.map(c=>({name:c.name,n:c.n,r24:+c.r24.toFixed(2),r7:+c.r7.toFixed(2),breadth:c.breadth,q:+c.q.toFixed(3),score:+c.score.toFixed(4)})),
 onchain_pools:STATE.onchain||ONCHAIN,source:"CoinGecko public API + Analyst onchain snapshot (key server-side only) + Solana RPC, no key in browser"};
 const u=URL.createObjectURL(new Blob([JSON.stringify(snap,null,2)],{type:"application/json"}));
 const l=document.createElement("a");l.href=u;l.download="divergence-daily-snapshot-"+STATE.ts.slice(0,10)+".json";l.click();URL.revokeObjectURL(u);};
$("copyScript").onclick=()=>navigator.clipboard.writeText($("script").textContent);
$("copyThread").onclick=()=>navigator.clipboard.writeText($("thread").textContent);
$("csvBtn").onclick=()=>{if(!STATE)return;const a=STATE.a;
 const csv="symbol,name,price_usd,change_24h,change_7d,change_30d,market_cap,volume_24h,turnover\n"+
 a.alts.map(c=>[c.symbol,`"${c.name}"`,c.current_price,ch(c,"24h"),ch(c,"7d"),ch(c,"30d"),c.market_cap,c.total_volume,c.market_cap?(c.total_volume/c.market_cap).toFixed(4):""].join(",")).join("\n");
 const u=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));const l=document.createElement("a");
 l.href=u;l.download="divergence-filtered-alts-"+STATE.ts.slice(0,10)+".csv";l.click();URL.revokeObjectURL(u);};
$("modeRaw").onclick=()=>{MODE="raw";sync();load();};
$("modeFiltered").onclick=()=>{MODE="filtered";sync();load();};
function sync(){$("modeRaw").classList.toggle("active",MODE==="raw");$("modeFiltered").classList.toggle("active",MODE==="filtered");}
document.querySelectorAll(".big").forEach(e=>{if(e.textContent.trim()==="—")e.classList.add("skeleton");});
if($("modePlain"))$("modePlain").onclick=()=>{CALM=false;applyMode();};
if($("modeCalm"))$("modeCalm").onclick=()=>{CALM=true;applyMode();if(STATE){drawShare();}};
if($("copyEvidence"))$("copyEvidence").onclick=async()=>{const el=$("evidenceLink");if(!el||!el.value)return;el.select();
 try{await navigator.clipboard.writeText(el.value);}catch(e){document.execCommand("copy");}
 if($("copyEvidenceMsg"))$("copyEvidenceMsg").textContent="Copied dated evidence link.";};
applyMode();showSharedEvidence();
sync();load();loadOnchain();setInterval(()=>{load();loadOnchain();},180000);

// Reveal on scroll
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target);}}),{threshold:.08});
document.querySelectorAll(".reveal").forEach((el,i)=>{el.style.transitionDelay=REDUCED?"0ms":((i%3)*90)+"ms";io.observe(el);});

// Top menu: professional dropdown panel, mobile bottom sheet
(function(){const btn=document.getElementById("menuBtn"),panel=document.getElementById("menuPanel"),backdrop=document.getElementById("menuBackdrop"),closeBtn=document.getElementById("menuClose");
if(!btn||!panel)return;
let timer=null;
const isOpen=()=>btn.getAttribute("aria-expanded")==="true";
function open(){clearTimeout(timer);panel.hidden=false;if(backdrop)backdrop.hidden=false;
 void panel.offsetWidth;panel.classList.add("open");if(backdrop)backdrop.classList.add("open");
 btn.setAttribute("aria-expanded","true");document.body.classList.add("menu-open");}
function close(refocus){panel.classList.remove("open");if(backdrop)backdrop.classList.remove("open");
 btn.setAttribute("aria-expanded","false");document.body.classList.remove("menu-open");
 clearTimeout(timer);timer=setTimeout(()=>{panel.hidden=true;if(backdrop)backdrop.hidden=true;},REDUCED?0:200);
 if(refocus)btn.focus();}
btn.addEventListener("click",e=>{e.stopPropagation();isOpen()?close():open();});
if(closeBtn)closeBtn.addEventListener("click",()=>close(true));
if(backdrop)backdrop.addEventListener("click",()=>close());
panel.addEventListener("click",e=>{if(e.target.closest("a"))close();});
document.addEventListener("click",e=>{if(isOpen()&&!e.target.closest(".nav"))close();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&isOpen())close(true);});
addEventListener("hashchange",()=>{if(isOpen())close();});})();

// Adoption edge: act today, my coins, exit-door checker
let ROLE=localStorage.getItem("divergence-role")||"creator";
if(!["creator","trader","writer"].includes(ROLE)){ROLE="creator";localStorage.setItem("divergence-role",ROLE);}
function renderAct(){
 if(!STATE||!$("actionList"))return;
 document.querySelectorAll(".role-btn").forEach(b=>{b.setAttribute("aria-pressed",b.dataset.role===ROLE?"true":"false");b.onclick=()=>{ROLE=b.dataset.role;localStorage.setItem("divergence-role",ROLE);renderAct();};});
 const a=STATE.a,g30=a.win["30d"].green,med=a.win["30d"].median,top=ONCHAIN&&ONCHAIN.pools&&ONCHAIN.pools[0];
 const poolLine=top?`${top.name} traded ${fmtMoney(top.volume_24h_usd)} through ${fmtMoney(top.reserve_usd)} reserve in that one pool${/\bSOL\b/i.test(top.name)?"":" (not a SOL pool, so not a SOL liquidity claim)"}. Check your trade size below before entering a thin pool.`:"Pool data is loading. Check pool size before entering.";
 const lists={
 trader:[`Market check: only ${g30.toFixed(0)} of 100 coins are up in 30 days, typical coin ${pct(med,1)}. Do not treat a busy chain as a broad rally.`,`Focus first on the leading group: ${STATE.leader||"see coin groups"}${STATE.confirmed?" (confirmed)":" (not confirmed yet)"}. Weak breadth means position size matters more.`,poolLine,`Flip rule: breadth to 50% with beat-SOL holding 55% changes the verdict. Until then, protect capital first.`],
 writer:[`Headline today: ${STATE.verdict}. Proof: ${g30.toFixed(0)}% green in 30 days, typical coin ${pct(med,1)}, network ${STATE.net.tps?Math.round(STATE.net.tps).toLocaleString()+" TPS":"TPS unavailable"}.`,`Second angle: ${a.stableShare.toFixed(0)}% of counted value is digital dollars. Headline value is not risk money.`,poolLine,`Copy the sourced thread below, keep CoinGecko credit, and state the timestamp and sample size.`],
 creator:[`Post the contrast, not the hype: ${STATE.net.tps?Math.round(STATE.net.tps).toLocaleString()+" TPS":"a busy network"}, but only ${g30.toFixed(0)} of 100 coins are up in 30 days and the typical coin is ${pct(med,1)}.`,`Make it visual in one tap: download the share card below, then copy the 60-second script or X thread. Keep the CoinGecko credit and timestamp on screen.`,`Give your audience a next step: follow the leading group, ${STATE.leader||"see coin groups"}${STATE.confirmed?" (confirmed)":" (not confirmed yet)"}, add coins to My coins, and check the exit door before chasing a thin pool.`,`Say what would change your mind: breadth back to 50% with beat-SOL holding 55%. That turns a hot take into a daily series people can trust.`]};
 $("actionList").innerHTML=lists[ROLE].map(x=>`<li>${x}</li>`).join("");
 const sel=$("watchSelect");sel.innerHTML=a.alts.map(c=>`<option value="${c.id}">${c.symbol.toUpperCase()} · ${c.name}</option>`).join("");
 $("watchAdd").onclick=()=>{const w=watchCoins();if(!w.includes(sel.value))w.push(sel.value);localStorage.setItem("divergence-watch",JSON.stringify(w.slice(0,20)));renderWatch();};
 $("notifyBtn").onclick=async()=>{if("Notification" in window)await Notification.requestPermission();renderWatch();};
 $("watchAlert").onchange=renderWatch; renderWatch(); renderExitPools();
}
function watchCoins(){try{return JSON.parse(localStorage.getItem("divergence-watch")||"[]");}catch(e){return[];}}
function renderWatch(){
 if(!STATE||!$("watchList"))return;const limit=Number($("watchAlert").value||10);
 const coins=watchCoins().map(id=>STATE.a.alts.find(c=>c.id===id)).filter(Boolean);
 $("watchList").innerHTML=coins.length?coins.map(c=>{const m=ch(c,"24h")||0;return `<div class="watch-item"><span class="watch-main">${coinIcon(c,"watch-icon")}<span><b>${esc(c.symbol.toUpperCase())}</b> <small>${esc(c.name||"")}</small> ${fmt$(c.current_price)}<br><span class="${cls(m)}">${pct(m)} 24h</span> · 7d ${pct(ch(c,"7d"))} ${Math.abs(m)>=limit?"· ⚠ alert level":""}</span></span><button data-remove="${c.id}" class="ghost" type="button">Remove</button></div>`;}).join(""):'<p class="note">No coins yet. Add the coins you actually hold or follow.</p>';
 document.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{localStorage.setItem("divergence-watch",JSON.stringify(watchCoins().filter(x=>x!==b.dataset.remove)));renderWatch();});
 const hits=coins.filter(c=>Math.abs(ch(c,"24h")||0)>=limit);
 if(hits.length&&"Notification" in window&&Notification.permission==="granted")new Notification("Divergence Daily alert",{body:hits.map(c=>c.symbol.toUpperCase()+" "+pct(ch(c,"24h"))+" in 24h").join(", ")});
}
function renderExitPools(){
 const sel=$("exitPool");if(!sel||!ONCHAIN||!ONCHAIN.pools)return;
 const old=sel.value;sel.innerHTML=ONCHAIN.pools.slice(0,8).map((p,i)=>`<option value="${i}">${p.name} · ${fmtMoney(p.reserve_usd)} in pool</option>`).join("");
 if(old)sel.value=old; $("exitBtn").onclick=checkExit; checkExit();
}
function checkExit(){
 if(!ONCHAIN||!ONCHAIN.pools||!$("exitResult"))return;
 const pool=ONCHAIN.pools[Number($("exitPool").value||0)],trade=Number($("exitTrade").value||0);
 if(!pool||!pool.reserve_usd||!trade)return;
 const share=trade/pool.reserve_usd*100,one=pool.reserve_usd*0.01,two=pool.reserve_usd*0.02;
 const read=share<1?"Small against this pool. Still check the live quote and fees.":share<2?"Noticeable. Expect some price movement and compare quotes.":share<5?"Large for this pool. Split the trade or find a deeper pool.":"Too large for comfort here. The exit door is narrow; use a deeper pool or much smaller size.";
 $("exitResult").innerHTML=`<span class="exit-pool-brand">${poolIcons(pool)}<b>${esc(pool.name)}</b></span><b>${fmtMoney(trade)} is ${share.toFixed(2)}% of the ${fmtMoney(pool.reserve_usd)} pool.</b> ${read}<br><span class="note">Size guide: 1% of pool = ${fmtMoney(one)} · 2% = ${fmtMoney(two)}. Rough check against this one pool's reserve denominator only, not a swap quote and not a SOL liquidity claim.</span>`;
}


// Active section + progress + rail sync
(function(){
 const links=[...document.querySelectorAll('.navlinks a,.rail a,.menu-panel a')];
 const byId={}; links.forEach(a=>{const id=a.getAttribute('href'); if(id&&id.startsWith('#')){(byId[id.slice(1)]=byId[id.slice(1)]||[]).push(a);}});
 const ids=Object.keys(byId);
 function setActive(id){
   links.forEach(a=>{const on=a.getAttribute('href')==='#'+id;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current');});
   document.querySelectorAll('.rail a.active').forEach(a=>a.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'}));
 }
 const obs=new IntersectionObserver(es=>{
   const vis=es.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
   if(vis) setActive(vis.target.id);
 },{rootMargin:'-30% 0px -55% 0px',threshold:[0,.1,.25,.5]});
 ids.forEach(id=>{const el=document.getElementById(id);if(el)obs.observe(el);});
 const bar=document.getElementById('progressBar');
 function prog(){const h=document.documentElement;const max=h.scrollHeight-h.clientHeight;if(bar)bar.style.width=(max>0?(h.scrollTop/max*100):0)+'%';}
 addEventListener('scroll',prog,{passive:true}); prog();
 // Drag-to-scroll rail on desktop
 const rail=document.querySelector('.rail');
 if(rail){let down=false,sx=0,sl=0;rail.addEventListener('pointerdown',e=>{down=true;sx=e.clientX;sl=rail.scrollLeft;});addEventListener('pointermove',e=>{if(down)rail.scrollLeft=sl-(e.clientX-sx);});addEventListener('pointerup',()=>down=false);}
})();

// Overview + menu views: hash router, deep links, back to overview
(function(){
 const titles={overview:"Overview",trust:"Trust check",act:"Act today",evidence:"Proof",onchain:"Pools","cohorts-sec":"Coin groups",findings:"Findings",archive:"Archive",brief:"Brief",method:"Method"};
 const aliases={top:"overview",home:"overview",overview:"overview",trust:"trust",act:"act",evidence:"evidence",proof:"evidence",onchain:"onchain",pools:"onchain","cohorts-sec":"cohorts-sec",cohorts:"cohorts-sec",groups:"cohorts-sec",findings:"findings",archive:"archive",brief:"brief",method:"method"};
 function routeFromHash(){const raw=decodeURIComponent(location.hash.replace(/^#\/?/,"")).split(/[?&]/)[0];return aliases[raw]||"overview";}
 function syncOverview(){document.querySelectorAll("[data-mirror]").forEach(el=>{const src=document.getElementById(el.dataset.mirror);if(src&&src.textContent.trim())el.textContent=src.textContent.trim();});}
 function applyRoute(scroll){
   const route=routeFromHash();document.body.dataset.route=route;
   const bar=document.getElementById("viewBar"),title=document.getElementById("viewTitle");
   if(bar)bar.hidden=route==="overview"; if(title)title.textContent=titles[route]||"";
   document.title=(route==="overview"?"":(titles[route]+" · "))+"Divergence Daily — Is Solana's market telling the same story as its chain?";
   document.querySelectorAll(".navlinks a,.rail a,.menu-panel a").forEach(a=>{
     const target=aliases[(a.getAttribute("href")||"").replace(/^#\/?/,"")];const on=target===route;
     a.classList.toggle("active",on);if(on)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
   });
   const method=document.getElementById("method");if(method&&route==="method")method.open=true;
   document.querySelectorAll("[data-view='"+route+"'] .reveal,[data-view='"+route+"'].reveal").forEach(el=>el.classList.add("in"));
   syncOverview();
   if(scroll)window.scrollTo({top:0,behavior:"instant"});
 }
 addEventListener("hashchange",()=>applyRoute(true));
 if("scrollRestoration" in history)history.scrollRestoration="manual";
 applyRoute(true);requestAnimationFrame(()=>window.scrollTo(0,0));
 let userScrolled=false;addEventListener("wheel",()=>userScrolled=true,{passive:true});addEventListener("touchmove",()=>userScrolled=true,{passive:true});
 const pinTop=()=>{if(!userScrolled)window.scrollTo(0,0);};
 addEventListener("load",pinTop);[400,1500,3000].forEach(ms=>setTimeout(pinTop,ms));
 syncOverview();setInterval(syncOverview,1000);
})();

// Market-terminal clear wins: searchable, sortable coin table with 7d sparklines
let MOVER_SORT={key:"rank",dir:1};
function sparkSVG(c){const pts=c&&c.sparkline_in_7d&&c.sparkline_in_7d.price;if(!pts||pts.length<2)return '<span class="note">—</span>';
 const min=Math.min(...pts),max=Math.max(...pts),range=(max-min)||1;
 const line=pts.filter((_,i)=>i%4===0||i===pts.length-1).map((v,i,arr)=>((i/(arr.length-1))*96).toFixed(1)+","+(26-((v-min)/range)*22).toFixed(1)).join(" ");
 const up=pts[pts.length-1]>=pts[0];
 return `<svg class="spark ${up?"pos":"neg"}" viewBox="0 0 96 28" width="96" height="28" role="img" aria-label="7 day price ${up?"up":"down"}"><polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;}
function renderMovers(){if(!STATE||!STATE.moverCoins||!$("movers"))return;
 const q=(($("coinSearch")&&$("coinSearch").value)||"").trim().toLowerCase();
 let coins=STATE.moverCoins.map((c,i)=>({c,rank:i+1})).filter(x=>!q||String(x.c.name).toLowerCase().includes(q)||String(x.c.symbol).toLowerCase().includes(q));
 const val=x=>{const c=x.c;switch(MOVER_SORT.key){case "price":return c.current_price||0;case "24h":return ch(c,"24h")??-1e9;case "7d":return ch(c,"7d")??-1e9;case "30d":return ch(c,"30d")??-1e9;case "volume":return c.total_volume||0;case "turnover":return c.market_cap?c.total_volume/c.market_cap:0;default:return x.rank;}};
 coins.sort((x,y)=>(val(x)-val(y))*MOVER_SORT.dir);
 $("moversTitle").textContent=MODE==="filtered"?`Filtered alts (n=${STATE.a.alts.length})`:`RAW top ${STATE.moversN} (stablecoins + wrapped included)`;
 if($("moversCount"))$("moversCount").textContent=coins.length+" shown";
 const th=(key,label)=>`<th><button type="button" class="sort-btn" data-sort="${key}" aria-label="Sort by ${label}">${label}${MOVER_SORT.key===key?(MOVER_SORT.dir>0?" ↑":" ↓"):""}</button></th>`;
 $("movers").innerHTML="<tr>"+th("rank","#")+"<th>Coin</th>"+th("price","Price")+th("24h","24h")+th("7d","7d")+th("30d","30d")+th("volume","Volume")+th("turnover","Turnover")+"<th>Last 7 days</th></tr>"+
  (coins.length?coins.map(({c,rank})=>`<tr><td>${rank}</td><td>${coinCell(c,c.name)}</td><td>${fmt$(c.current_price)}</td><td class="${cls(ch(c,"24h")||0)}">${pct(ch(c,"24h"))}</td><td class="${cls(ch(c,"7d")||0)}">${pct(ch(c,"7d"))}</td><td class="${cls(ch(c,"30d")||0)}">${pct(ch(c,"30d"))}</td><td>${fmtBig(c.total_volume)}</td><td>${c.market_cap?(c.total_volume/c.market_cap).toFixed(3):"—"}</td><td>${sparkSVG(c)}</td></tr>`).join(""):'<tr><td colspan="9">No coin matches that search.</td></tr>');
 document.querySelectorAll(".sort-btn").forEach(b=>b.addEventListener("click",()=>{const k=b.dataset.sort;if(MOVER_SORT.key===k)MOVER_SORT.dir*=-1;else MOVER_SORT={key:k,dir:k==="rank"?1:-1};renderMovers();}));}
(function(){const s=$("coinSearch");if(s)s.addEventListener("input",renderMovers);
 addEventListener("keydown",e=>{const tag=(e.target&&e.target.tagName)||"";if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT")return;
  if(e.key==="/"||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k")){e.preventDefault();location.hash="#/findings";setTimeout(()=>{const el=$("coinSearch");if(el)el.focus();},60);}});})();

// Sentiment poll wiring: local vote only, change or clear any time.
function pollVote(){try{return parsePollVote(localStorage.getItem("divergence-sentiment-v1"));}catch(e){return null;}}
function renderPoll(){
 const box=$("pollResult");if(!box)return;
 const vote=pollVote();
 document.querySelectorAll(".poll-option").forEach(b=>{
  const on=b.dataset.poll===vote;
  b.classList.toggle("selected",on);
  b.setAttribute("aria-pressed",on?"true":"false");});
 const clear=$("pollClear");if(clear)clear.hidden=!vote;
 if(!vote){box.hidden=true;box.innerHTML="";return;}
 const w=STATE&&STATE.a?STATE.a.win["30d"]:null;
 const msg=pollMessage(vote,w?{count:w.count,n:w.n,green:w.green,median:w.median}:null);
 const src=STATE?(STATE.cached?"labelled cached sample":"live read"):"loading";
 const bar=w?`<div class="poll-compare">
   <div class="poll-row"><span>Your feeling</span><strong>${esc(POLL_OPTIONS[vote].label)}</strong></div>
   <div class="poll-row"><span>Coins up · 30d</span><strong>${w.count} of ${w.n} (${Math.round(w.green)}%)</strong></div>
   <div class="poll-bar" role="img" aria-label="${Math.round(w.green)} of 100 counted coins up over 30 days, healthy line at 50"><i style="width:${clamp(w.green,0,100)}%"></i><em aria-hidden="true"></em></div>
   <div class="poll-scale" aria-hidden="true"><span>0</span><span>Healthy line · 50</span><span>100</span></div>
  </div>`:"";
 box.innerHTML=`<p class="poll-result-kicker">Your call vs the market · ${src}</p><h3>${esc(msg.headline)}</h3><p>${esc(msg.body)}</p>${bar}<p class="note">Tap another option to change your vote. No crowd total is shown, because this static page has no vote server to count one honestly.</p>`;
 box.hidden=false;
}
(function(){
 const opts=document.querySelectorAll(".poll-option");
 if(!opts.length)return;
 opts.forEach(b=>b.addEventListener("click",()=>{
  try{localStorage.setItem("divergence-sentiment-v1",JSON.stringify({vote:b.dataset.poll,date:pollDayKey()}));}catch(e){}
  renderPoll();}));
 const clear=$("pollClear");
 if(clear)clear.addEventListener("click",()=>{
  try{localStorage.removeItem("divergence-sentiment-v1");}catch(e){}
  renderPoll();});
 renderPoll();
})();
