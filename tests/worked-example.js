// Worked example: r24=5pp M24=1, r7=10pp M7=1, breadth75 B=0.5, q=1 A=1
// score = 0.5+0.25+0.075+0.10 = 0.925. Run: node tests/worked-example.js
const fs=require('fs');let s=fs.readFileSync(__dirname+'/../js/app.js','utf8').split('async function load')[0];
global.document={getElementById:()=>({})};global.window={};
eval(s);
const tok=(a,b,v,m)=>({symbol:'x',price_change_percentage_24h:a,price_change_percentage_7d_in_currency:b,total_volume:v,market_cap:m});
const r=cohortScore([tok(6,12,50,100),tok(6,12,50,100),tok(6,12,50,100),tok(-1,12,50,100)],tok(1,2,0,1),[0.1,0.2,0.3]);
console.assert(Math.abs(r.score-0.925)<1e-9,'score');
console.log('PASS',r);
