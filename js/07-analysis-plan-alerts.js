/* Market structure, sessions, the market analysis popup, the trade plan, price alerts and the live-feel effects.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- v3: tabs, structure, sessions, auto lines, market analysis, 6-month history ---------- */
const UNIT={'EUR/USD':'USD per EUR','GBP/USD':'USD per GBP','USD/JPY':'JPY per USD','XAU/USD':'USD per troy oz','US30':'Dow Jones · points','NAS100':'Nasdaq 100 · points'};
const PIP={'EUR/USD':.0001,'GBP/USD':.0001,'USD/JPY':.01,'XAU/USD':.1,'US30':1,'NAS100':1}; // change XAU to .01 if your broker uses 0.01. Indices: 1 point
const UL=p=>PIP[p]>=1?'pts':'pips',IDXPV=1;   // IDXPV = USD per point per 1.00 lot for US30 / NAS100 (brokers differ, edit to match yours)
const SESS=[['Asia',0,9,'#7c8cf5'],['London',7,16,'#e9a14a'],['New York',12,21,'#4fb8a8']]; // UTC, shifts with daylight saving
const tk={};let autoL=[],sessL=[],evs=[],trS=0,lastV='',lastSc=0,snap=null,older=false,lastHr='',lastEv={},notif=false,mlog={};
try{mlog=JSON.parse(localStorage.getItem('fxlog'))||{}}catch(e){}
async function pollTabs(){if(document.hidden)return;let ok=false;
  if(!noBin){try{const j=await getJSON(DV+'/api/v3/ticker/24hr?symbols=['+Object.values(BIN).map(x=>`"${x}"`).join(',')+']');
    j.forEach(x=>{const p=Object.keys(BIN).find(k=>BIN[k]===x.symbol);tk[p]={p:+x.lastPrice,chg:+x.priceChange,pct:+x.priceChangePercent}});ok=true}catch(e){}}
  await Promise.all(Object.keys(KR).filter(p=>!(ok&&BIN[p])).map(async p=>{try{const j=await getJSON(KAPI+'Ticker?pair='+KR[p]),o=Object.values(j.result)[0],l=+o.c[0],op=+o.o;
    if(l>0&&op>0)tk[p]={p:l,chg:l-op,pct:(l/op-1)*100}}catch(e){}}));
  try{const j=await getJSON('/api/quote?q=1',5000);Object.keys(j).forEach(k=>{if(PAIRS[k])tk[k]=j[k]})}catch(e){}
  drawTabs()}
const pairInfo=p=>{const t=tk[p],up=t&&t.chg>=0;return t?`<span class="font-medium">${t.p.toFixed(PAIRS[p].d)}</span> <span class="${up?'up':'down'}">${up?'▲':'▼'} ${(Math.abs(t.chg)/PIP[p]).toFixed(1)} ${UL(p)} · ${up?'+':''}${t.pct.toFixed(2)}%</span>`:'<span style="color:var(--mut)">–</span>'};
function drawTabs(){
  const b=$('pairBtn'),m=$('pairMenu');if(!b)return;const sub='display:block;font-style:normal;font-size:.72rem;color:var(--mut)';
  b.innerHTML=`<span class="text-left"><b class="block text-sm">${state.pair}</b><i style="${sub}">${UNIT[state.pair]}</i></span><span class="ml-2 text-xs">${pairInfo(state.pair)}</span><span aria-hidden="true" style="color:var(--mut)">▾</span>`;
  m.innerHTML=Object.keys(PAIRS).map(p=>`<button data-pair="${p}" class="flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm" style="color:inherit;${p===state.pair?'background:var(--seg)':''}"><span><b class="block">${p}</b><i style="${sub}">${UNIT[p]}</i></span><span class="text-right text-xs">${pairInfo(p)}</span></button>`).join('')}
function swings(d,k=3){const H=[],L=[];for(let i=k;i<d.length-k;i++){let h=1,l=1;for(let j=1;j<=k;j++){if(d[i].high<=d[i-j].high||d[i].high<=d[i+j].high)h=0;if(d[i].low>=d[i-j].low||d[i].low>=d[i+j].low)l=0}
  if(h)H.push({i,time:d[i].time,price:d[i].high});if(l)L.push({i,time:d[i].time,price:d[i].low})}return{H,L}}
function autoLines(d){const{H,L}=swings(d),out=[];
  const pick=(a,up)=>{const s=a.slice(-3);for(let y=s.length-1;y>0;y--)for(let x=y-1;x>=0;x--){const p=s[x],q=s[y];if(up?q.price<=p.price:q.price>=p.price)continue;
    const m=(q.price-p.price)/(q.i-p.i);let ok=1;for(let i=p.i+1;i<q.i;i++){const v=p.price+m*(i-p.i);if(up?d[i].close<v:d[i].close>v){ok=0;break}}if(ok)return{p1:p,p2:q}}return null};
  [pick(L,true),pick(H,false)].forEach(l=>l&&out.push({p1:{time:l.p1.time,price:l.p1.price},p2:{time:l.p2.time,price:l.p2.price}}));return out}
function sessions(d){if(TFS[state.tf][0]>=86400)return[];const last=d[d.length-1].time,day=Math.floor(last/86400)*86400,out=[];
  SESS.forEach(([n,a,b,c])=>{let got=0;for(let o=0;o>-4&&got<2;o--){const s=day+o*86400+a*3600,e=day+o*86400+b*3600;if(s>last)continue;
    const w=d.filter(x=>x.time>=s&&x.time<e);if(!w.length)continue;got++;out.push({n,c,hi:Math.max(...w.map(x=>x.high)),lo:Math.min(...w.map(x=>x.low)),t1:w[0].time,t2:w[w.length-1].time})}});return out}
function structure(d,k=CFG.pivot){const{H,L}=swings(d,k),hm=new Map(H.map(s=>[s.i,s])),lm=new Map(L.map(s=>[s.i,s])),ev=[];let tr=0,lh=null,ll=null;
  for(let i=0;i<d.length;i++){const a=hm.get(i-k),b=lm.get(i-k);if(a)lh={...a,done:0};if(b)ll={...b,done:0};const c=d[i].close;
    if(lh&&!lh.done&&c>lh.price){lh.done=1;ev.push({type:tr<0?'CHoCH':tr>0?'BOS':'',dir:1,t1:lh.time,t2:d[i].time,price:lh.price});tr=1}
    else if(ll&&!ll.done&&c<ll.price){ll.done=1;ev.push({type:tr>0?'CHoCH':tr<0?'BOS':'',dir:-1,t1:ll.time,t2:d[i].time,price:ll.price});tr=-1}}
  return{ev:ev.filter(e=>e.type),tr}}
function drawExtra(ts,se,pw){
  const X=t=>ts.timeToCoordinate(t),Y=p=>se.priceToCoordinate(p),seg=(x1,y1,x2,y2,c,txt,dash)=>{cx.strokeStyle=cx.fillStyle=c;cx.lineWidth=1;cx.setLineDash(dash||[]);line(x1,y1,x2,y2);cx.setLineDash([]);if(txt)cx.fillText(txt,x1+4,y1-4)};
  cx.font='11px Figtree, sans-serif';
  if(state.ind.auto)autoL.forEach(d=>{const x1=X(d.p1.time),x2=X(d.p2.time),y1=Y(d.p1.price),y2=Y(d.p2.price);if(x1==null||x2==null||y1==null||y2==null||x1===x2)return;const ex=Math.max(pw,x2);seg(x1,y1,ex,y2+(y2-y1)*(ex-x2)/(x2-x1),'#8b8fa8','Auto',[3,4])});
  if(state.ind.sess){const th=(data.length?data[data.length-1].close:0)*CFG.merge/100,pts=[];
    sessL.forEach(l=>{const y=Y(l.price);if(y==null)return;const x1=X(l.t1);seg(x1==null?0:x1,y,pw,y,l.c,null,l.prev?[6,4]:null);pts.push({y,p:l.price,t:l.text,c:l.c})});
    pts.sort((p,q)=>p.p-q.p);const cl=[];pts.forEach(q=>{const c=cl[cl.length-1];if(c&&q.p-c.last<th){c.t+=' / '+q.t;c.last=q.p}else cl.push({t:q.t,c:q.c,last:q.p,y:q.y})});
    cx.textAlign='right';cl.forEach(c=>{cx.fillStyle=c.c;cx.fillText(c.t,pw-6,c.y-4)});cx.textAlign='start'}
  if(state.ind.struct)evs.slice(-6).forEach(e=>{const x1=X(e.t1),x2=X(e.t2),y=Y(e.price);if(x1==null||x2==null||y==null)return;const c=e.dir>0?'#2BB673':'#E5566D';seg(x1,y,x2,y,c,null,[5,3]);cx.fillStyle=c;cx.fillText(e.type,(x1+x2)/2-12,e.dir>0?y-5:y+13)})}
const curSess=()=>{const h=new Date().getUTCHours(),n=SESS.filter(s=>h>=s[1]&&h<s[2]).map(s=>s[0]);return n.length?n.join(' + '):'Off-hours'};
function mktRender(){
  if(!snap)return;const e=evs[evs.length-1];
  $('mktBody').innerHTML=`<p class="text-sm leading-relaxed">${state.pair}: <b>${vLabel(lastV)}</b> (${lastSc} confirmation${lastSc===1?"":"s"}). Structure is <b>${trS>0?'bullish':trS<0?'bearish':'unclear'}</b>. ${e?`Last ${e.type}: ${e.dir>0?'bullish':'bearish'} close beyond ${fmt(e.price)} at ${new Date(e.t2*1000).toUTCString().slice(17,22)} UTC.`:'No BOS or CHoCH in view.'} Nearest support ${fmt(lv.S[0])}, resistance ${fmt(lv.R[0])}. Session: ${curSess()}. RSI ${snap.r.toFixed(0)}; price is ${snap.px>snap.e9?'above':'below'} EMA 9.</p>
   <label class="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" id="ntf" ${notif?'checked':''}> Notify me hourly</label>
   <h3 class="mt-4 text-sm text-zinc-400">Hourly log (${state.pair})</h3><ul>${(mlog[state.pair]||[]).map(t=>`<li class="border-b py-2 text-sm" style="border-color:var(--line)">${t}</li>`).join('')||'<li class="py-2 text-sm text-zinc-400">The next entry is added at the top of the hour.</li>'}</ul>`;
  $('ntf').onchange=async e=>{notif=e.target.checked;if(notif&&window.Notification&&Notification.permission==='default')await Notification.requestPermission()}}
function addLog(){
  if(!snap)return;const p=state.pair,e=evs[evs.length-1],k=e?e.type+e.t2:'',hh=String(new Date().getHours()).padStart(2,'0');
  const ph=!e?'No BOS or CHoCH in view':k!==lastEv[p]?`New ${e.dir>0?'bullish':'bearish'} ${e.type} ${e.dir>0?'above':'below'} ${fmt(e.price)}`:`No new structure break (last: ${e.dir>0?'bullish':'bearish'} ${e.type} at ${fmt(e.price)})`;
  lastEv[p]=k;const txt=`${hh}:00 ${p}: ${ph}. RSI ${snap.r.toFixed(0)}. Price ${snap.px>snap.e9?'above':'below'} EMA 9. ${vLabel(lastV)}.`;
  mlog[p]=[txt].concat(mlog[p]||[]).slice(0,24);try{localStorage.setItem('fxlog',JSON.stringify(mlog))}catch(x){}
  if(notif&&window.Notification&&Notification.permission==='granted')new Notification('FX Lens',{body:txt});mktRender()}
mainC.timeScale().subscribeVisibleLogicalRangeChange(async r=>{
  if(!r||r.from>15||older||!data.length||!BIN[state.pair]||prov!=='binance'||state.tf==='5H'||data.length>=5000||data[0].time<Date.now()/1000-183*86400)return;
  older=true;const my=seq;
  try{const q=`/api/v3/klines?symbol=${BIN[state.pair]}&interval=${BI[state.tf]}&limit=1000&endTime=${data[0].time*1000-1}`;let j;
    try{j=await getJSON('https://data-api.binance.vision'+q)}catch(e){j=await getJSON('https://api.binance.com'+q)}
    if(my!==seq||!j.length)return;const cut=Date.now()/1000-183*86400;
    const add=j.map(k=>({time:Math.floor(k[0]/1000),open:+k[1],high:+k[2],low:+k[3],close:+k[4]})).filter(b=>b.time>=cut&&b.time<data[0].time);
    if(!add.length)return;const vr=mainC.timeScale().getVisibleLogicalRange();data=add.concat(data);
    const c=cache.get(cid(state.pair,state.tf));if(c)c.bars=data;
    paint(true);if(vr)mainC.timeScale().setVisibleLogicalRange({from:vr.from+add.length,to:vr.to+add.length})}
  catch(e){}finally{older=false}});


/* ---------- v5: trade plan, alerts, session bar, shortcuts ---------- */
{const _st=structure;let _k='',_v;structure=function(d,k){const kk=d.length+'|'+d[0].time+'|'+d[d.length-1].close+'|'+(k||CFG.pivot);if(kk!==_k){_v=_st(d,k);_k=kk}return _v}}
let _sd;const saveDrawsSoon=()=>{clearTimeout(_sd);_sd=setTimeout(()=>{try{localStorage.setItem('fxdraws',JSON.stringify(draws))}catch(e){}},400)};
const setSrc=(t,bad)=>{const e=$('srcTag');e.textContent=t;e.style.color=bad?'var(--down)':'var(--up)';e.style.borderColor=bad?'var(--down)':'var(--up)'};
const OZ=100;let plan=null,planLn=[];   // OZ = ounces per gold lot; pip sizes live in PIP above
const pipVal=(p,px)=>IDX[p]?IDXPV:p==='USD/JPY'?1000/px:p==='XAU/USD'?PIP[p]*OZ:10;   // USD per pip per 1.00 lot
function planRender(){
  const o=$('pOut');planLn.forEach(([s,l])=>s.removePriceLine(l));planLn=[];
  if(!plan||!plan.dir){o.innerHTML='<span class="text-zinc-400">No entry yet. The plan appears when the analyst finds one.</span>';return}
  const acc=+$('pAcc').value||0,rk=+$('pRisk').value||0,brk=+$('pBrk').value,p=PIP[state.pair],off=brk>0?brk-plan.px:0,pv=pipVal(state.pair,plan.px);
  const slp=Math.abs(plan.px-plan.SL)/p,tpp=Math.abs(plan.TP-plan.px)/p,raw=slp>0?acc*rk/100/(slp*pv):0,L=Math.floor(raw*100)/100,real=L*slp*pv;
  const e=plan.px+off,sl=plan.SL+off,tp=plan.TP+off,w=[];
  if(raw>0&&L<0.01)w.push('Below the 0.01 lot minimum for this stop. Skip it or widen your risk.');if(plan.rr<1.5)w.push('Risk to reward is under 1.5.');
  const r=(k,v,c='')=>`<div class="flex justify-between py-1"><span class="text-zinc-400">${k}</span><span class="font-medium ${c}">${v}</span></div>`;
  o.innerHTML=r(plan.dir>0?'Example long entry':'Example short entry',fmt(e)+(off?` <span class="text-zinc-400">(chart ${fmt(plan.px)})</span>`:''))+r('Example stop',`${fmt(sl)} · ${slp.toFixed(1)} ${UL(state.pair)}`,'down')+r('Example target',`${fmt(tp)} · ${tpp.toFixed(1)} ${UL(state.pair)}`,'up')+r('Lots',L.toFixed(2))+r('Risk',`$${real.toFixed(2)}`)+r('Risk / reward','1 : '+plan.rr.toFixed(1))+w.map(x=>`<p class="mt-1 text-xs down">${x}</p>`).join('');
  plan.txt=`Educational example, not advice: ${state.pair} ${plan.dir>0?'long':'short'} | Entry ${fmt(e)} | SL ${fmt(sl)} (${slp.toFixed(1)} ${UL(state.pair)}) | TP ${fmt(tp)} (${tpp.toFixed(1)} ${UL(state.pair)}) | Lots ${L.toFixed(2)} | Risk $${real.toFixed(2)} | ${plan.b1.replace(/<[^>]*>/g,'')}`;
  [['Entry',plan.px,'#8892a6'],['SL',plan.SL,'#E5566D'],['TP',plan.TP,'#2BB673']].forEach(([t,v,c])=>[candle,area].forEach(s=>planLn.push([s,s.createPriceLine({price:v,color:c,lineWidth:1,lineStyle:3,axisLabelVisible:true,title:t})])))}
let alerts={};try{alerts=JSON.parse(localStorage.getItem('fxalerts'))||{}}catch(e){}let alLn=[];
const saveAl=()=>{try{localStorage.setItem('fxalerts',JSON.stringify(alerts))}catch(e){}};
function drawAlerts(){alLn.forEach(([s,l])=>s.removePriceLine(l));alLn=[];(alerts[state.pair]||[]).forEach(a=>[candle,area].forEach(s=>alLn.push([s,s.createPriceLine({price:a.price,color:'#B8860B',lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Alert'})])))}
function toast(t){const d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;right:16px;bottom:16px;z-index:60;padding:10px 14px;border-radius:10px;background:var(--panel);border:1px solid var(--accent);box-shadow:0 6px 24px rgba(0,0,0,.2)';document.body.appendChild(d);setTimeout(()=>d.remove(),6000);if(window.Notification&&Notification.permission==='granted')new Notification('Gold Diggers FX',{body:t})}
function checkAlerts(px){const L=alerts[state.pair]||[],hit=a=>a.above?px>=a.price:px<=a.price;if(!L.some(hit))return;L.filter(hit).forEach(a=>toast(`${state.pair} crossed ${fmt(a.price)}`));alerts[state.pair]=L.filter(a=>!hit(a));saveAl();drawAlerts()}
box.addEventListener('contextmenu',e=>{e.preventDefault();const[,y]=ptr(e),se=activeSeries(),pr=se.coordinateToPrice(y);if(pr==null||!data.length)return;
  const L=alerts[state.pair]=alerts[state.pair]||[],i=L.findIndex(a=>Math.abs(se.priceToCoordinate(a.price)-y)<8);
  if(i>=0)L.splice(i,1);else{L.push({price:+pr.toFixed(PAIRS[state.pair].d),above:pr>data[data.length-1].close});if(window.Notification&&Notification.permission==='default')Notification.requestPermission()}
  saveAl();drawAlerts()});
function sessBar(){const n=new Date(),m=n.getUTCHours()*60+n.getUTCMinutes(),t=[];let c='';
  SESS.forEach(([nm,a,b])=>{const open=m>=a*60&&m<b*60;if(open)t.push(nm);const d1=(a*60-m+1440)%1440,d2=(b*60-m+1440)%1440;if(!open&&d1<=15)c=`${nm} opens in ${d1} min`;if(open&&d2<=15)c=`${nm} closes in ${d2} min`});
  const e=$('sessBar');e.classList.remove('hidden');e.innerHTML=`<span class="${t.length?'up':''}">●</span> ${t.join(' + ')||'Off-hours'}${c?` · <span style="color:var(--accent)">${c}</span>`:''}`}



/* ---------- per-trade ticks and labelled demo ticks ---------- */
let tp=0,tq=0,demoT=null;
function tick(p){tp=p;if(tq)return;tq=1;requestAnimationFrame(()=>{tq=0;const L=data[data.length-1];if(!L||!tp)return;applyBar({time:L.time,open:L.open,high:Math.max(L.high,tp),low:Math.min(L.low,tp),close:tp})})}
function demoOff(){if(demoT){clearInterval(demoT);demoT=null}}
function demoOn(){demoOff();demoT=setInterval(()=>{const L=data[data.length-1];if(!L)return;const step=L.close*PAIRS[state.pair].vol/294*6*gauss(Math.random);tick(+(L.close+step).toFixed(PAIRS[state.pair].d))},1000)}

/* ---------- live feel: tick flash, timestamp, polling fallback ---------- */
let lastPx=0,pollT=null;
function tickFx(p){const e=$('price');if(lastPx&&p!==lastPx){e.style.color=p>lastPx?'var(--up)':'var(--down)';setTimeout(()=>{e.style.color=''},450)}lastPx=p;if(!demoT)setSrc(prov==='idx'?'Futures feed · '+new Date().toLocaleTimeString():(prov==='kraken'?'Kraken':'Binance')+' live · '+new Date().toLocaleTimeString(),0)}
function feed(b){
  if(state.tf==='5H'){if(!rawH)return;rawH[b.time]=b;const bk=Math.floor(b.time/18000)*18000,hs=Object.values(rawH).filter(h=>Math.floor(h.time/18000)*18000===bk).sort((p,q)=>p.time-q.time);
    b={time:bk,open:hs[0].open,high:Math.max(...hs.map(h=>h.high)),low:Math.min(...hs.map(h=>h.low)),close:hs[hs.length-1].close}}
  applyBar(b)}
function startPoll(){if(pollT)return;pollT=setInterval(async()=>{
  if(document.hidden||!subKey||prov==='alpha'||prov==='sim'||prov==='idx'||!(BIN[state.pair]||KR[state.pair])||(ws&&ws.readyState===1))return;
  try{(await klines(state.pair,BI[state.tf],state.tf==='5H'?6:2)).forEach(feed);
    live('● Live · refreshing every 1 s (stream unavailable)','var(--up)')}
  catch(e){live('Live data unreachable. Check your connection, then press Refresh.','var(--down)')}},1000)}


