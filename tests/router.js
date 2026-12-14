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
