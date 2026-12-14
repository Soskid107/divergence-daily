// Consensus trust layer: since-yesterday diff + dated evidence link.
// Run: node tests/consensus.js
const fs=require('fs');
let s=fs.readFileSync(__dirname+'/../js/app.js','utf8').split('async function load')[0];
global.document={getElementById:()=>({}),body:{classList:{add(){}}}};
global.window={};global.localStorage={getItem:()=>null,setItem(){}};
eval(s);
const d=sinceDiff(
 {date:'2026-12-13',verdict:'Rotation, not recovery',g30:25.4,median30:-20.6,stableShare:77.6,beat7:62.7,tps:1400},
 {date:'2026-12-14',verdict:'Busy chain, weak market',g30:26.2,median30:-21.4,stableShare:77.6,beat7:89.6,tps:1502});
console.assert(d.g30===0.8&&d.median30===-0.8&&d.beat7===26.9&&d.tps===102,'diff '+JSON.stringify(d));
console.assert(sinceDiff(null,d)===null,'no prior day, no invented diff');
const url=evidenceUrl('https://example.com/divergence/',{date:'2026-12-14',verdict:'Busy chain, weak market',
 g30:17,g30n:67,median30:-20.6,beat7:60,beat7n:67,sol7:-6.2,stable:77.6,tps:1502,n:67,
 asof:'2026-12-14 14:17 UTC',source:'cached sample'});
console.assert(url.includes('date=2026-12-14')&&url.includes('g30=17')&&url.includes('g30n=67')&&
 url.includes('beat7n=67')&&url.endsWith('#/trust'),'evidence url '+url);
console.assert(module.exports.isThinPool({reserve_usd:109716})&&!module.exports.isThinPool({reserve_usd:250000}),'thin pool denominator threshold');
console.log('PASS consensus',d);
console.log(url);
