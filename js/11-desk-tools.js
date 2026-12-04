/* Part of Gold Diggers FX (loads last). Tools desk:
   Backtest, signal history, trade journal, alerts, on-chart risk tool, news warning, cloud sync.
   Loaded after the main script, so it shares its globals (state, data, PAIRS, candles, metrics...). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const J=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const W=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const fx=(p,v)=>v==null||!isFinite(v)?'–':(+v).toFixed(PAIRS[p].d);
const tm=t=>new Date(t).toLocaleString([], {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const note=t=>{try{toast(t)}catch(e){}};

/* ================= cloud sync (Supabase user_data) ================= */
const SK=['fxdraws','fxalerts','fxrules','fxplan','fxind','fxma','fxtheme','fxjournal','fxhist'];
const sb=()=>window.gdfxAuth,user=()=>window.gdfxUser;
let sync={state:'off',at:null,msg:''},timers={};
const origSet=Storage.prototype.setItem;
Storage.prototype.setItem=function(k,v){
  const track=this===localStorage&&SK.indexOf(k)>=0,same=track&&this.getItem(k)===String(v);
  origSet.call(this,k,v);
  if(track&&!same){origSet.call(this,'fxts_'+k,new Date().toISOString());push(k)}};
function setTag(){const e=$('dkSync');if(!e)return;e.textContent=sync.state==='ok'?'Synced '+(sync.at?sync.at.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):''):sync.state==='err'?'Sync problem: '+sync.msg:'Sync off (local only)';e.style.color=sync.state==='ok'?'var(--up)':sync.state==='err'?'var(--down)':'var(--mut)'}
function push(k){
  if(!sb()||!user())return;clearTimeout(timers[k]);
  timers[k]=setTimeout(async()=>{try{const raw=localStorage.getItem(k);if(raw==null)return;
    const ts=localStorage.getItem('fxts_'+k)||new Date().toISOString();
    const r=await sb().from('user_data').upsert({user_id:user().id,key:k,value:{v:raw},updated_at:ts},{onConflict:'user_id,key'});
    if(r.error)throw r.error;sync={state:'ok',at:new Date()}}catch(e){sync={state:'err',msg:/relation|does not exist|schema cache/i.test(e.message||'')?'run the sync setup SQL':(e.message||'failed')}}setTag()},1500)}
const mById=(a,b)=>{const m=new Map();[].concat(JSON.parse(b||'[]'),JSON.parse(a||'[]')).forEach(x=>{const o=m.get(x.id);if(!o||(x.u||0)>=(o.u||0))m.set(x.id,x)});return JSON.stringify([...m.values()].sort((p,q)=>(q.t||0)-(p.t||0)))};
const mDraws=(a,b)=>{const A=JSON.parse(a||'{}'),B=JSON.parse(b||'{}'),o={};new Set(Object.keys(A).concat(Object.keys(B))).forEach(k=>{const seen=new Set();o[k]=[].concat(B[k]||[],A[k]||[]).filter(x=>{const s=JSON.stringify(x);if(seen.has(s))return false;seen.add(s);return true})});return JSON.stringify(o)};
const mAlerts=(a,b)=>{const A=JSON.parse(a||'{}'),B=JSON.parse(b||'{}'),o={};new Set(Object.keys(A).concat(Object.keys(B))).forEach(k=>{const m=new Map();[].concat(B[k]||[],A[k]||[]).forEach(x=>m.set(x.price,x));o[k]=[...m.values()]});return JSON.stringify(o)};
const MERGE={fxrules:mById,fxjournal:mById,fxhist:mById},FIRST={fxdraws:mDraws,fxalerts:mAlerts};   // FIRST: union only on a device that never synced, afterwards newest wins so deletes stick
const applyLocal=(k,raw,ts)=>{origSet.call(localStorage,k,raw);origSet.call(localStorage,'fxts_'+k,ts)};
async function pull(){
  const r=await sb().from('user_data').select('key,value,updated_at');if(r.error)throw r.error;
  const rem=new Map(r.data.map(x=>[x.key,x]));let changed=false;
  SK.forEach(k=>{const rr=rem.get(k),lraw=localStorage.getItem(k),lts=localStorage.getItem('fxts_'+k),rraw=rr&&rr.value&&rr.value.v;
    if(!rr){if(lraw!=null)push(k);return}
    if(lraw==null){applyLocal(k,rraw,rr.updated_at);changed=true;return}
    if(lraw===rraw){origSet.call(localStorage,'fxts_'+k,rr.updated_at);return}
    if(MERGE[k]){let m;try{m=MERGE[k](lraw,rraw)}catch(e){m=lraw}
      if(m!==lraw){applyLocal(k,m,new Date().toISOString());changed=true}
      if(m!==rraw){if(m===lraw)origSet.call(localStorage,'fxts_'+k,new Date().toISOString());push(k)}return}
    if(!lts&&FIRST[k]){let m;try{m=FIRST[k](lraw,rraw)}catch(e){m=rraw}applyLocal(k,m,new Date().toISOString());push(k);changed=changed||m!==lraw;return}
    if(!lts||new Date(rr.updated_at)>new Date(lts)){applyLocal(k,rraw,rr.updated_at);changed=true}
    else if(new Date(lts)>new Date(rr.updated_at))push(k)});
  if(changed){let last=0;try{last=+sessionStorage.getItem('fxpullreload')||0}catch(e){}
    if(Date.now()-last>30000){try{sessionStorage.setItem('fxpullreload',String(Date.now()))}catch(e){}location.reload()}}}
(async function boot(){
  for(let i=0;i<40&&!(sb()&&user());i++)await new Promise(r=>setTimeout(r,500));
  if(!sb()||!user()){setTag();return}
  try{await pull();sync={state:'ok',at:new Date()}}catch(e){sync={state:'err',msg:/relation|does not exist|schema cache/i.test(e.message||'')?'run the sync setup SQL':(e.message||'failed')}}setTag()})();

/* ---- one-time move of drawings saved under the old timeframe names ---- */
(function migrate(){
  try{if(localStorage.getItem('fxmig1'))return;
    const map={'5min':'M5','1H':'H1','1D':'M15','1W':'H1','1M':'H4','3M':'D1','1Y':'D1'};let n=0;
    Object.keys(draws).forEach(k=>{const i=k.indexOf('|'),p=k.slice(0,i),t=k.slice(i+1);if(!map[t])return;
      const d=p+'|'+map[t];draws[d]=(draws[d]||[]).concat(draws[k]);delete draws[k];n++});
    localStorage.setItem('fxmig1','1');
    if(n){W('fxdraws',draws);try{analyzeDraws()}catch(e){}note('Moved '+n+' saved drawing set'+(n>1?'s':'')+' to the new timeframes')}}catch(e){}})();

/* ================= news calendar ================= */
let news=[],newsOk=null;
const CCY={'EUR/USD':['EUR','USD'],'GBP/USD':['GBP','USD'],'USD/JPY':['USD','JPY'],'XAU/USD':['USD'],'US30':['USD'],'NAS100':['USD']};
async function loadNews(){try{const r=await fetch('/api/news');if(!r.ok)throw 0;const j=await r.json();news=(j.events||[]).map(e=>({...e,t:Date.parse(e.date)})).filter(e=>isFinite(e.t)).sort((a,b)=>a.t-b.t);newsOk=true}catch(e){newsOk=false}paintNews()}
const evFor=(pair,from,to)=>news.filter(e=>(CCY[pair]||['USD']).indexOf(e.country)>=0&&e.t>=Date.now()+from&&e.t<=Date.now()+to);
const MIN=6e4;
function inTxt(ms){const m=Math.round(ms/MIN);if(m<0)return Math.abs(m)+' min ago';if(m<60)return 'in '+m+' min';const h=Math.floor(m/60);return 'in '+h+'h '+(m%60)+'m'}
window.deskNews=function(pair){
  if(newsOk===false)return 'the economic calendar could not be loaded, so check one before trading around major data releases.';
  if(newsOk==null)return 'the economic calendar is still loading, so check one before trading around major data releases.';
  const E=evFor(pair,-30*MIN,24*36e5);
  if(!E.length)return 'no high-impact news found for '+pair+' in the next 24 hours (calendar feed, may be incomplete).';
  return 'high-impact news ahead: '+E.slice(0,3).map(e=>`${e.country} ${e.title} ${inTxt(e.t-Date.now())}`).join('; ')+'. Price can jump and spreads widen around releases.'};
window.deskNewsSoon=pair=>newsOk?evFor(pair,-30*MIN,60*MIN).length>0:false;
function paintNews(){
  let b=$('newsBar');
  if(!b){const tip=$('tip');if(!tip)return;b=document.createElement('div');b.id='newsBar';b.className='hidden';b.style.cssText='margin:8px 12px 0;padding:8px 14px;border-radius:12px;border:1px solid var(--accent);background:var(--panel);font-size:.82rem';tip.insertAdjacentElement('beforebegin',b)}
  const E=newsOk?evFor(state.pair,-30*MIN,60*MIN):[];
  if(!E.length){b.classList.add('hidden')}else{b.classList.remove('hidden');b.innerHTML='<b style="color:var(--accent)">News warning</b> · '+E.slice(0,2).map(e=>`${esc(e.country)} ${esc(e.title)} ${inTxt(e.t-Date.now())}`).join(' · ')+' · expect sharp moves and wider spreads. Many traders stand aside.'}
  if(cur==='nw')render()}

/* ================= signal history (Ask AI reports) ================= */
const IV={'1h':3600,'4h':14400,'1d':86400,'1w':604800};
window.deskLog=function(o){
  if(!o||!o.dir)return;const L=J('fxhist',[]),now=Date.now();
  if(L.find(x=>x.pair===o.pair&&x.tf===o.tf&&x.dir===o.dir&&x.status==='open'&&!x.del&&now-x.t<6*36e5))return;
  L.unshift({id:uid(),t:now,pair:o.pair,tf:o.tf,dir:o.dir,entry:o.entry,sl:o.sl,tp:o.tp,conf:o.conf,style:o.style,status:'open',u:now});W('fxhist',L.slice(0,300))};
let resolving=false;
async function resolveHist(){
  if(resolving)return;resolving=true;
  try{const L=J('fxhist',[]);let ch=false;
    await pool(L.filter(x=>x.status==='open'&&!x.del),3,async x=>{
      if(Date.now()-x.t>30*864e5){x.status='expired';x.u=Date.now();ch=true;return}
      let b;try{b=await candles(x.pair,x.tf)}catch(e){return}
      let filled=x.style!=='limit';const span=(IV[x.tf]||3600)*1000;
      for(const k of b){const t0=k.time*1000;if(filled?t0<x.t:t0+span<=x.t)continue;
        if(!filled){if(k.low<=x.entry&&k.high>=x.entry)filled=true;else continue}
        const hs=x.dir>0?k.low<=x.sl:k.high>=x.sl,ht=x.dir>0?k.high>=x.tp:k.low<=x.tp;
        if(hs){x.status='loss';x.u=Date.now();ch=true;break}if(ht){x.status='win';x.u=Date.now();ch=true;break}}});
    if(ch)W('fxhist',L)}finally{resolving=false}}

/* ================= backtest ================= */
const bEma=(a,n)=>{const k=2/(n+1);let e=null;return a.map((v,i)=>{e=e==null?v:v*k+e*(1-k);return i<n-1?null:e})};
const bSma=(a,n)=>a.map((_,i)=>{if(i<n-1)return null;let s=0;for(let j=i-n+1;j<=i;j++)s+=a[j];return s/n});
function bRsi(c,n=14){const o=Array(c.length).fill(null);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=d>0?d:0,v=d<0?-d:0;
  if(i<=n){g+=u;l+=v;if(i===n){g/=n;l/=n;o[i]=l===0?100:100-100/(1+g/l)}}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+v)/n;o[i]=l===0?100:100-100/(1+g/l)}}return o}
function bAtr(b,n=14){const o=Array(b.length).fill(null);let a=0;for(let i=1;i<b.length;i++){const tr=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));
  if(i<=n){a+=tr;if(i===n){a/=n;o[i]=a}}else{a=(a*(n-1)+tr)/n;o[i]=a}}return o}
const STRATS=[
 ['EMA 9 / SMA 20 cross (with 50 SMA trend)',X=>i=>{const{e9,s20,s50,c}=X;if(i<51||[e9[i],e9[i-1],s20[i],s20[i-1],s50[i]].some(v=>v==null))return 0;
   return e9[i-1]<=s20[i-1]&&e9[i]>s20[i]&&c[i]>s50[i]?1:e9[i-1]>=s20[i-1]&&e9[i]<s20[i]&&c[i]<s50[i]?-1:0}],
 ['RSI reversal (30 / 70)',X=>i=>{const r=X.rsi;if(i<15||r[i]==null||r[i-1]==null)return 0;return r[i-1]<30&&r[i]>=30?1:r[i-1]>70&&r[i]<=70?-1:0}],
 ['20-bar breakout',X=>{const st=i=>{if(i<21)return 0;let hh=-1e18,ll=1e18;for(let j=i-20;j<i;j++){hh=Math.max(hh,X.b[j].high);ll=Math.min(ll,X.b[j].low)}return X.c[i]>hh?1:X.c[i]<ll?-1:0};return i=>{const s=st(i);return s&&s!==st(i-1)?s:0}}],
 ['Bollinger bounce (20, 2)',X=>i=>{const{c,bu,bl}=X;if(i<21||bu[i]==null||bu[i-1]==null)return 0;return c[i-1]<bl[i-1]&&c[i]>bl[i]?1:c[i-1]>bu[i-1]&&c[i]<bu[i]?-1:0}],
 ['Engulfing candle with 50 SMA trend',X=>i=>{const{b,c,s50}=X;if(i<51||s50[i]==null)return 0;const p=b[i-1],k=b[i];
   const bull=p.close<p.open&&k.close>k.open&&k.close>p.open&&k.open<p.close,bear=p.close>p.open&&k.close<k.open&&k.close<p.open&&k.open>p.close;
   return bull&&c[i]>s50[i]?1:bear&&c[i]<s50[i]?-1:0}],
 ['Trend pullback (RSI back through 45 / 55)',X=>i=>{const{rsi,s20,s50,c}=X;if(i<51||rsi[i]==null||rsi[i-1]==null||s50[i]==null||s20[i]==null)return 0;
   return s20[i]>s50[i]&&c[i]>s50[i]&&rsi[i-1]<45&&rsi[i]>=45?1:s20[i]<s50[i]&&c[i]<s50[i]&&rsi[i-1]>55&&rsi[i]<=55?-1:0}]];
function btRun(b,mk,o,X){const sg=mk(X),T=[];let i=55;
  while(i<b.length-2){const dir=sg(i),a=X.atr[i];if(!dir||a==null){i++;continue}
    const en=b[i+1].open,risk=o.k*a,sl=en-dir*risk,tp=en+dir*risk*o.rr;let r=null,j=i+1,end=Math.min(b.length-1,i+1+60);
    for(;j<=end;j++){const k=b[j],hs=dir>0?k.low<=sl:k.high>=sl,ht=dir>0?k.high>=tp:k.low<=tp;if(hs){r=-1;break}if(ht){r=o.rr;break}}
    if(r==null){if(end<i+1+60)break;j=end;r=(b[end].close-en)*dir/risk}
    T.push(r-o.cost);i=j+1}
  return T}
function btStats(T){const n=T.length,w=T.filter(x=>x>0),l=T.filter(x=>x<=0),sum=a=>a.reduce((s,x)=>s+x,0);let c=0,pk=0,dd=0;const eq=T.map(x=>c+=x);eq.forEach(v=>{pk=Math.max(pk,v);dd=Math.max(dd,pk-v)});
  return{n,wr:n?w.length/n*100:0,avg:n?sum(T)/n:0,tot:sum(T),pf:l.length&&sum(l)<0?sum(w)/-sum(l):(w.length?99:0),dd,eq}}
const spark=(eq,w=84,h=26)=>{if(eq.length<2)return '';const a=eq.length>120?eq.filter((_,i)=>i%Math.ceil(eq.length/120)===0):eq,mn=Math.min(0,...a),mx=Math.max(0,...a),sx=i=>i/(a.length-1)*w,sy=v=>h-(v-mn)/((mx-mn)||1)*h;
  return`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><line x1="0" x2="${w}" y1="${sy(0)}" y2="${sy(0)}" stroke="var(--line)"/><polyline fill="none" stroke="${a[a.length-1]>=0?'var(--up)':'var(--down)'}" stroke-width="1.6" points="${a.map((v,i)=>sx(i).toFixed(1)+','+sy(v).toFixed(1)).join(' ')}"/></svg>`};
const BT={k:1.5,rr:2,cost:.05};
function renderBT(){
  const b=data||[];
  if(b.length<120)return'<p class="dk-mut">Not enough candles loaded yet. Wait for the chart to load, then open this tab again.</p>';
  const c=b.map(x=>x.close),s20=bSma(c,20),sd=c.map((_,i)=>{if(i<19)return null;let s=0;for(let j=i-19;j<=i;j++)s+=(c[j]-s20[i])**2;return Math.sqrt(s/20)});
  const X={b,c,e9:bEma(c,9),s20,s50:bSma(c,50),rsi:bRsi(c),atr:bAtr(b),bu:s20.map((m,i)=>m==null?null:m+2*sd[i]),bl:s20.map((m,i)=>m==null?null:m-2*sd[i])};
  const R=STRATS.map(([name,mk])=>({name,s:btStats(btRun(b,mk,BT,X))})).sort((p,q)=>q.s.avg-p.s.avg);
  const fromD=new Date(b[0].time*1000).toLocaleDateString([], {day:'2-digit',month:'short',year:'2-digit'}),toD=new Date(b[b.length-1].time*1000).toLocaleDateString([], {day:'2-digit',month:'short',year:'2-digit'});
  const verdict=s=>s.n<30?['Too few trades','var(--mut)']:s.avg>=.15&&s.pf>=1.2?['Positive edge','var(--up)']:s.avg>0?['Marginal','var(--accent)']:['Negative','var(--down)'];
  return`<div class="dk-card"><b>${state.pair} · ${state.tf}</b> <span class="dk-mut">${b.length} candles, ${fromD} to ${toD}${prov==='sim'?' · <b style="color:var(--down)">SIMULATED data, results are meaningless</b>':''}</span>
   <div class="dk-grid"><label>Stop (× ATR)<input class="dk-in" data-bt="k" type="number" step="0.1" min="0.3" value="${BT.k}"></label><label>Target (R)<input class="dk-in" data-bt="rr" type="number" step="0.1" min="0.5" value="${BT.rr}"></label><label>Cost per trade (R)<input class="dk-in" data-bt="cost" type="number" step="0.01" min="0" value="${BT.cost}"></label></div></div>
   <table class="dk-t"><tr class="dk-mut"><th>Strategy</th><th>Trades</th><th>Win %</th><th>Avg R</th><th>Total R</th><th>PF</th><th>Max DD</th><th></th></tr>
   ${R.map(({name,s})=>{const v=verdict(s);return`<tr><td>${esc(name)}<br><span style="color:${v[1]};font-size:.72rem;font-weight:600">${v[0]}</span></td><td>${s.n}</td><td>${s.wr.toFixed(0)}%</td><td style="color:${s.avg>0?'var(--up)':'var(--down)'}">${s.avg.toFixed(2)}</td><td>${s.tot.toFixed(1)}</td><td>${s.pf>=99?'∞':s.pf.toFixed(2)}</td><td>${s.dd.toFixed(1)}</td><td>${spark(s.eq)}</td></tr>`}).join('')}</table>
   <p class="dk-mut" style="margin-top:10px">R is one unit of risk (the stop distance). Each trade enters on the next candle's open, exits at the stop or the target (stop wins if both are touched in one candle), or after 60 candles. Results are in-sample on the candles loaded here, include only the cost you set above, and do not predict the future. Under 30 trades is not a reliable sample. Change the pair or timeframe on the chart and reopen to test another market.</p>`}

/* ================= journal ================= */
function jStat(t){const dir=t.side==='buy'?1:-1,risk=Math.abs(t.entry-t.sl)||1e-9,r=(t.exit-t.entry)*dir/risk,usd=(t.exit-t.entry)*dir/PIP[t.pair]*pipVal(t.pair,t.entry)*(t.lots||0);return{r,usd}}
function renderJR(){
  const L=live(J('fxjournal',[])),cl=L.filter(t=>t.exit!=null),S=cl.map(jStat),win=S.filter(x=>x.r>0).length,tr=S.reduce((s,x)=>s+x.r,0),tu=S.reduce((s,x)=>s+x.usd,0);
  const pl=typeof plan!=='undefined'&&plan&&plan.dir?plan:null;
  return`<div class="dk-card"><b>Log a trade</b>
   <div class="dk-grid"><label>Market<select class="dk-in" id="dkj_pair">${Object.keys(PAIRS).map(p=>`<option ${p===state.pair?'selected':''}>${p}</option>`).join('')}</select></label>
   <label>Side<select class="dk-in" id="dkj_side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
   <label>Lots<input class="dk-in" id="dkj_lots" type="number" step="0.01" min="0" value="0.01"></label>
   <label>Entry<input class="dk-in" id="dkj_entry" type="number" step="any"></label><label>Stop loss<input class="dk-in" id="dkj_sl" type="number" step="any"></label><label>Target<input class="dk-in" id="dkj_tp" type="number" step="any"></label></div>
   <input class="dk-in" id="dkj_note" placeholder="Why did you take it? (optional)" style="margin-top:8px">
   <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="chip" data-a="jfill">Fill from ${rt?'risk tool':pl?'trade plan':'chart price'}</button><button class="chip on" data-a="jadd">Add trade</button></div></div>
   ${cl.length?`<div class="dk-card" style="display:flex;gap:18px;flex-wrap:wrap"><span>Closed <b>${cl.length}</b></span><span>Win rate <b>${(win/cl.length*100).toFixed(0)}%</b></span><span>Total <b style="color:${tr>=0?'var(--up)':'var(--down)'}">${tr.toFixed(2)} R</b></span><span>Avg <b>${(tr/cl.length).toFixed(2)} R</b></span><span>P&amp;L <b style="color:${tu>=0?'var(--up)':'var(--down)'}">$${tu.toFixed(2)}</b></span></div>`:''}
   ${L.length?`<table class="dk-t"><tr class="dk-mut"><th>When</th><th>Trade</th><th>Levels</th><th>Result</th><th></th></tr>${L.map(t=>{const s=t.exit!=null?jStat(t):null;return`<tr><td>${tm(t.t)}</td><td><b>${esc(t.pair)}</b> ${t.side}<br><span class="dk-mut">${t.lots} lots</span>${t.note?`<br><span class="dk-mut">${esc(t.note)}</span>`:''}</td><td class="dk-mut">E ${fx(t.pair,t.entry)}<br>SL ${fx(t.pair,t.sl)}<br>TP ${fx(t.pair,t.tp)}</td>
     <td>${s?`<b style="color:${s.r>=0?'var(--up)':'var(--down)'}">${s.r.toFixed(2)} R</b><br>$${s.usd.toFixed(2)}<br><span class="dk-mut">exit ${fx(t.pair,t.exit)}</span>`:`<input class="dk-in" style="width:90px" data-jx="${t.id}" type="number" step="any" placeholder="Exit price"><br><button class="chip" style="margin-top:4px" data-a="jclose" data-id="${t.id}">Close</button>`}</td><td><button class="chip" data-a="jdel" data-id="${t.id}" aria-label="Delete">✕</button></td></tr>`}).join('')}</table>`:'<p class="dk-mut">No trades yet. Log your trades here to see your real win rate and total R.</p>'}
   <p class="dk-mut">Stored in your browser and synced to your account when cloud sync is on.</p>`}

/* ================= alerts ================= */
const armed={};
const live=a=>a.filter(x=>!x.del);
function listRules(){return live(J('fxrules',[]))}
function renderAL(){
  const pa=[];Object.keys(alerts||{}).forEach(p=>(alerts[p]||[]).forEach(a=>pa.push({p,a})));const R=listRules();
  return`<div class="dk-card"><b>New alert</b>
   <div class="dk-grid"><label>Market<select class="dk-in" id="dka_pair">${Object.keys(PAIRS).map(p=>`<option ${p===state.pair?'selected':''}>${p}</option>`).join('')}</select></label>
   <label>When<select class="dk-in" id="dka_type"><option value="price">Price reaches</option><option value="rsi>">RSI rises above</option><option value="rsi<">RSI falls below</option><option value="buy">Technical rating turns Buy</option><option value="sell">Technical rating turns Sell</option></select></label>
   <label>Level<input class="dk-in" id="dka_val" type="number" step="any" placeholder="price or RSI"></label>
   <label>Timeframe<select class="dk-in" id="dka_tf"><option value="1h">1h</option><option value="4h" selected>4h</option><option value="1d">1d</option></select></label></div>
   <button class="chip on" style="margin-top:8px" data-a="aadd">Add alert</button>
   <p class="dk-mut" style="margin:8px 0 0">Alerts fire while this page is open (a popup, plus a browser notification if you allow it). On the chart, right-click (desktop) also adds or removes a price alert.</p></div>
   <h4 class="dk-h">Price alerts</h4>${pa.length?pa.map(x=>`<div class="dk-row"><span><b>${x.p}</b> ${x.a.above?'rises to':'falls to'} ${fx(x.p,x.a.price)}</span><button class="chip" data-a="apdel" data-p="${x.p}" data-v="${x.a.price}">Remove</button></div>`).join(''):'<p class="dk-mut">None.</p>'}
   <h4 class="dk-h">Indicator alerts</h4>${R.length?R.map(r=>`<div class="dk-row"><span><b>${r.pair}</b> ${r.type==='rsi>'?'RSI above '+r.val:r.type==='rsi<'?'RSI below '+r.val:'rating turns '+r.type} <span class="dk-mut">(${r.tf})</span></span><button class="chip" data-a="ardel" data-id="${r.id}">Remove</button></div>`).join(''):'<p class="dk-mut">None.</p>'}`}
async function checkRules(){
  const all=J('fxrules',[]),R=live(all);if(!R.length||document.hidden)return;let ch=false;
  await pool(R,3,async r=>{let fire=false,txt='';
    try{const b=await candles(r.pair,r.tf);
      if(r.type==='rsi>'||r.type==='rsi<'){const v=rsiL(b.map(x=>x.close));fire=r.type==='rsi>'?v>=r.val:v<=r.val;txt=`${r.pair} ${r.tf} RSI is ${v.toFixed(1)} (${r.type==='rsi>'?'above':'below'} ${r.val})`}
      else{const m=metrics(b,PAIRS[r.pair].d);fire=r.type==='buy'?m.sign>0:m.sign<0;txt=`${r.pair} ${r.tf} technical rating is now ${m.rating}`}}catch(e){}
    if(fire){note(txt);ch=true;const o=all.find(z=>z.id===r.id);if(o){o.del=1;o.u=Date.now()}try{if(window.Notification&&Notification.permission==='granted')new Notification('Gold Diggers FX',{body:txt})}catch(e){}}});
  if(ch){W('fxrules',all);if(cur==='al')render()}}
function checkOtherPrices(){
  if(typeof tk==='undefined'||!alerts)return;let ch=false;
  Object.keys(alerts).forEach(p=>{if(p===state.pair||!tk[p]||!tk[p].p)return;const px=tk[p].p,L=alerts[p]||[],hit=a=>a.above?px>=a.price:px<=a.price;
    if(L.some(hit)){L.filter(hit).forEach(a=>note(p+' reached '+fx(p,a.price)));alerts[p]=L.filter(a=>!hit(a));ch=true}});
  if(ch){try{saveAl()}catch(e){}if(cur==='al')render()}}
setInterval(checkRules,60000);setInterval(checkOtherPrices,3000);

/* ================= risk tool (draggable entry / stop / target) ================= */
let rt=null,drg=null;
const RC={entry:'#8892a6',sl:'#E5566D',tp:'#2BB673'};
function rtLines(){if(!rt)return;rt.ln.forEach(([s,l])=>{try{s.removePriceLine(l)}catch(e){}});rt.ln=[];
  [['entry','Entry'],['sl','Stop'],['tp','Target']].forEach(([k,t])=>[candle,area].forEach(s=>rt.ln.push([s,s.createPriceLine({price:rt[k],color:RC[k],lineWidth:2,lineStyle:0,axisLabelVisible:true,title:t}),k])))}
function rtUpdate(){if(!rt)return;rt.ln.forEach(([s,l,k])=>l.applyOptions({price:rt[k]}));const e=$('dkRisk');if(e)e.innerHTML=rtOut()}
function rtCalc(){const acc=+$('pAcc').value||0,rk=+$('pRisk').value||0,p=rt.pair,slp=Math.abs(rt.entry-rt.sl)/PIP[p],tpp=Math.abs(rt.tp-rt.entry)/PIP[p],pv=pipVal(p,rt.entry),raw=slp>0?acc*rk/100/(slp*pv):0,L=Math.floor(raw*100)/100;
  return{acc,rk,slp,tpp,L,risk:L*slp*pv,rew:L*tpp*pv,rr:slp?tpp/slp:0,raw}}
function rtOut(){if(!rt)return'';const c=rtCalc(),p=rt.pair,row=(k,v)=>`<div class="dk-row"><span class="dk-mut">${k}</span><b>${v}</b></div>`;
  return row('Entry',fx(p,rt.entry))+row('Stop loss',fx(p,rt.sl)+' · '+c.slp.toFixed(1)+' '+UL(p))+row('Target',fx(p,rt.tp)+' · '+c.tpp.toFixed(1)+' '+UL(p))+row('Reward : risk','1 : '+c.rr.toFixed(2))+row('Lots at '+c.rk+'% risk of $'+c.acc,c.L.toFixed(2))+row('Risk if stopped','<span style="color:var(--down)">−$'+c.risk.toFixed(2)+'</span>')+row('Reward if target hit','<span style="color:var(--up)">+$'+c.rew.toFixed(2)+'</span>')+(c.raw>0&&c.L<.01?'<p style="color:var(--down)">Below the 0.01 lot minimum for this stop.</p>':'')+(c.rr<1.5?'<p style="color:var(--accent)">Reward : risk is under 1.5.</p>':'')}
function rtPlace(dir){if(!data.length)return;const L=data[data.length-1],a=bAtr(data)[data.length-1]||L.close*.002,d=PAIRS[state.pair].d,r=v=>+v.toFixed(d);
  rtClear(true);rt={pair:state.pair,dir,entry:r(L.close),sl:r(L.close-dir*1.5*a),tp:r(L.close+dir*3*a),ln:[]};rtLines();render()}
function rtClear(quiet){if(rt){rt.ln.forEach(([s,l])=>{try{s.removePriceLine(l)}catch(e){}})}rt=null;if(!quiet)render()}
function rtHit(y){if(!rt)return null;const s=activeSeries();for(const k of ['entry','sl','tp']){const c=s.priceToCoordinate(rt[k]);if(c!=null&&Math.abs(c-y)<=8)return k}return null}
function ptY(e){const t=e.touches&&e.touches[0]||e;return ptr({clientX:t.clientX,clientY:t.clientY})[1]}
['mousedown','touchstart'].forEach(ev=>box.addEventListener(ev,e=>{if(!rt||rt.pair!==state.pair)return;const k=rtHit(ptY(e));if(!k)return;
  drg=k;e.stopPropagation();e.preventDefault();mainC.applyOptions({handleScroll:false,handleScale:false})},{capture:true,passive:false}));
['mousemove','touchmove'].forEach(ev=>window.addEventListener(ev,e=>{
  if(drg){const pr=activeSeries().coordinateToPrice(ptY(e));if(pr==null)return;const d=PAIRS[state.pair].d,v=+pr.toFixed(d),dir=rt.dir;
    if(drg==='entry')rt.entry=v;else if(drg==='sl'){if((rt.entry-v)*dir>0)rt.sl=v}else if((v-rt.entry)*dir>0)rt.tp=v;
    rtUpdate();e.preventDefault&&e.cancelable&&e.preventDefault()}
  else if(rt&&rt.pair===state.pair&&box.contains(e.target)&&e.type==='mousemove'){const m=$('main');m.style.cursor=rtHit(ptr(e)[1])?'ns-resize':''}},{passive:false}));
['mouseup','touchend','touchcancel'].forEach(ev=>window.addEventListener(ev,()=>{if(drg){drg=null;mainC.applyOptions({handleScroll:true,handleScale:true})}}));
setInterval(()=>{if(rt&&rt.pair!==state.pair){rt.ln.forEach(([s,l])=>{try{s.removePriceLine(l)}catch(e){}});rt.ln=[];rt.hidden=true}else if(rt&&rt.hidden&&rt.pair===state.pair){rt.hidden=false;rtLines()}},700);
function renderRK(){
  return`<div class="dk-card"><b>Risk tool</b><p class="dk-mut" style="margin:4px 0 8px">Place entry, stop and target lines on the chart, then drag them. Lots, money at risk and reward update as you move them. It uses the balance and risk % from the Trade plan panel.</p>
   <div class="dk-grid"><label>Balance $<input class="dk-in" data-pl="pAcc" type="number" min="0" value="${$('pAcc').value}"></label><label>Risk %<input class="dk-in" data-pl="pRisk" type="number" step="0.1" min="0" value="${$('pRisk').value}"></label></div>
   <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="chip on" data-a="rlong">Place long</button><button class="chip on" data-a="rshort">Place short</button>${rt?'<button class="chip" data-a="rclear">Remove from chart</button>':''}</div></div>
   ${rt?`<div class="dk-card"><b>${rt.pair} · ${rt.dir>0?'long':'short'}</b><div id="dkRisk">${rtOut()}</div><div style="display:flex;gap:8px;margin-top:8px"><button class="chip" data-a="rjournal">Log to journal</button></div></div><p class="dk-mut">Close this panel to drag the lines on the chart. Lines show for ${rt.pair} only.</p>`:''}`}

/* ================= desk panel ================= */
const css=document.createElement('style');
css.textContent=`#deskP.hidden{display:none}#deskP:not(.hidden){display:flex}
.dk-mut{color:var(--mut);font-size:.82rem}.dk-card{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;background:var(--bg)}
.dk-in{border:1px solid var(--line);border-radius:8px;padding:6px 8px;background:var(--seg);color:inherit;width:100%;font-size:.85rem}
.dk-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;font-size:.75rem;color:var(--mut)}@media(max-width:520px){.dk-grid{grid-template-columns:repeat(2,1fr)}}
.dk-t{width:100%;border-collapse:collapse;font-size:.82rem}.dk-t th{text-align:left;font-weight:500;padding:4px 6px 4px 0}.dk-t td{padding:7px 6px 7px 0;border-top:1px solid var(--line);vertical-align:top}
.dk-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line);font-size:.85rem}.dk-h{margin:16px 0 4px;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;color:var(--mut)}
.dk-live{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:999px;font-size:.72rem;font-weight:700;letter-spacing:.06em;border:1.5px solid currentColor;white-space:nowrap}
.dk-live i{width:7px;height:7px;border-radius:50%;background:currentColor}.dk-live.live{color:var(--up)}.dk-live.live i{animation:dkp 1.4s infinite}.dk-live.dly{color:var(--accent)}.dk-live.sim{color:#fff;background:var(--down);border-color:var(--down)}.dk-live.off{color:var(--mut)}
@keyframes dkp{50%{opacity:.25}}
.dk-disc{margin-top:16px;padding-top:10px;border-top:1px solid var(--line)}
@media print{html,body{height:auto!important}body>*:not(#askP){display:none!important}#askP{position:static!important;display:block!important;width:auto!important;border:0!important;box-shadow:none!important}#askF,#askX,#askP .chip{display:none!important}#askO{overflow:visible!important}}
.dk-b{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.72rem;font-weight:600;border:1px solid currentColor}`;
document.head.appendChild(css);
const P=document.createElement('div');P.id='deskP';P.className='hidden';P.setAttribute('role','dialog');P.setAttribute('aria-label','Tools desk');
P.style.cssText='position:fixed;top:0;right:0;bottom:0;width:min(600px,100vw);z-index:61;background:var(--panel);border-left:1px solid var(--line);box-shadow:-12px 0 40px rgba(0,0,0,.18);flex-direction:column';
const TABS=[['bt','Backtest'],['hi','Signals'],['jr','Journal'],['al','Alerts'],['rk','Risk'],['nw','News'],['ac','Account']];
P.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line)"><b>Tools desk <span id="dkSync" style="font-weight:400;font-size:.75rem"></span></b><button class="chip" id="dkX" aria-label="Close">Close</button></div>
<div id="dkTabs" class="scroll-x" style="display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid var(--line)">${TABS.map(([k,t])=>`<button class="chip shrink-0" data-tab="${k}">${t}</button>`).join('')}</div>
<div id="dkBody" style="flex:1;overflow-y:auto;padding:6px 16px 24px;font-size:.9rem;line-height:1.5"></div>`;
document.body.appendChild(P);
let cur='bt';
function renderHI(){
  const L=live(J('fxhist',[]));setTimeout(()=>{if(cur==='hi')resolveHist().then(()=>{if(cur==='hi')render()})},0);
  const done=L.filter(x=>x.status==='win'||x.status==='loss'),band=(lo,hi)=>{const s=done.filter(x=>x.conf>=lo&&x.conf<hi);return s.length?Math.round(s.filter(x=>x.status==='win').length/s.length*100)+'% of '+s.length:'no data'};
  const col={win:'var(--up)',loss:'var(--down)',open:'var(--accent)',expired:'var(--mut)'};
  return`<div class="dk-card"><b>Signal history</b><p class="dk-mut" style="margin:4px 0 0">Every trade setup from Ask AI is logged here and checked against later candles: did price reach the target or the stop first? This shows how the setups actually performed for you, not a promise.</p>
   ${done.length?`<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:8px"><span>Resolved <b>${done.length}</b></span><span>Win rate <b>${Math.round(done.filter(x=>x.status==='win').length/done.length*100)}%</b></span><span class="dk-mut">High confidence: ${band(70,101)} · Medium: ${band(45,70)} · Low: ${band(0,45)}</span></div>`:''}</div>
   ${L.length?`<table class="dk-t"><tr class="dk-mut"><th>When</th><th>Setup</th><th>Conf.</th><th>Levels</th><th>Result</th></tr>${L.map(x=>`<tr><td>${tm(x.t)}</td><td><b>${esc(x.pair)}</b> ${x.dir>0?'buy':'sell'}<br><span class="dk-mut">${esc(x.tf)} · ${x.style}</span></td><td>${x.conf==null?'–':x.conf}</td><td class="dk-mut">E ${fx(x.pair,x.entry)}<br>SL ${fx(x.pair,x.sl)}<br>TP ${fx(x.pair,x.tp)}</td><td><span class="dk-b" style="color:${col[x.status]||'var(--mut)'}">${x.status}</span></td></tr>`).join('')}</table><button class="chip" style="margin-top:10px" data-a="hclear">Clear history</button>`:'<p class="dk-mut">Nothing yet. Open Ask AI and analyse a market that has a trade setup.</p>'}`}
function renderNW(){
  if(newsOk==null)return'<p class="dk-mut">Loading the calendar…</p>';
  if(!newsOk)return'<p style="color:var(--down)">The economic calendar could not be loaded.</p><p class="dk-mut">It comes from a free public feed through this site. Try again later.</p><button class="chip" data-a="nrefresh">Retry</button>';
  const E=news.filter(e=>e.t>Date.now()-36e5).slice(0,40);
  return`<p class="dk-mut">High-impact events only, shown in your local time. Events that affect <b>${state.pair}</b> (${(CCY[state.pair]||[]).join(', ')}) are highlighted.</p>
   ${E.length?`<table class="dk-t"><tr class="dk-mut"><th>When</th><th></th><th>Event</th><th>Forecast</th><th>Previous</th></tr>${E.map(e=>{const rel=(CCY[state.pair]||[]).indexOf(e.country)>=0;return`<tr style="${rel?'background:var(--seg)':''}"><td>${tm(e.t)}<br><span class="dk-mut">${inTxt(e.t-Date.now())}</span></td><td><b>${esc(e.country)}</b></td><td>${esc(e.title)}</td><td>${esc(e.forecast||'–')}</td><td>${esc(e.previous||'–')}</td></tr>`}).join('')}</table>`:'<p class="dk-mut">No high-impact events listed for the rest of this week.</p>'}
   <p class="dk-mut" style="margin-top:10px">Unofficial public calendar feed, may be late or incomplete. Always confirm with your broker's calendar.</p>`}
let acInfo=null;
function renderAC(){
  const u=user();
  if(!sb()||!u)return'<div class="dk-card"><b>Account</b><p class="dk-mut">Sign-in is not active on this page, so everything stays in this browser only.</p></div>';
  setTimeout(async()=>{if(acInfo)return;acInfo={};try{const a=await sb().from('profiles').select('username').eq('id',u.id).maybeSingle();acInfo.name=a.data&&a.data.username}catch(e){}
    try{const s=await sb().rpc('admin_stats');if(!s.error)acInfo.admin=s.data}catch(e){}if(cur==='ac')render()},0);
  const A=acInfo&&acInfo.admin;
  return`<div class="dk-card"><b>${esc((acInfo&&acInfo.name)||'Your account')}</b><div class="dk-mut">${esc(u.email||'')}</div>
   <p style="margin:10px 0 4px">Cloud sync keeps your drawings, alerts, journal, signal history, trade plan, indicator choices and theme on your account, so they follow you to any device.</p>
   <div id="dkSync2" style="font-weight:600">${sync.state==='ok'?'Synced '+(sync.at?sync.at.toLocaleTimeString():''):sync.state==='err'?'Sync problem: '+esc(sync.msg):'Not syncing'}</div>
   <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="chip" data-a="syncnow">Sync now</button><button class="chip" data-a="signout">Sign out</button></div></div>
   ${A?`<div class="dk-card"><b>Admin · sign-ups</b><div style="display:flex;gap:18px;margin:6px 0"><span>Total <b>${A.total}</b></span><span>Last 7 days <b>${A.last7}</b></span></div>${(A.recent||[]).map(r=>`<div class="dk-row"><span>${esc(r.username)}</span><span class="dk-mut">${tm(Date.parse(r.created_at))}</span></div>`).join('')}</div>`:''}`}
function render(){
  document.querySelectorAll('#dkTabs .chip').forEach(b=>b.classList.toggle('on',b.dataset.tab===cur));
  const f={bt:renderBT,hi:renderHI,jr:renderJR,al:renderAL,rk:renderRK,nw:renderNW,ac:renderAC}[cur];
  const body=$('dkBody'),keep=body.scrollTop;body.innerHTML=f()+(cur==='ac'?'<div class="dk-card"><b>Trader dashboard</b><p class="dk-mut">Totals, entries, exits, profits, instruments and timeframes for all traders, loaded from an Excel file.</p><a class="chip" href="dashboard.html" target="_blank" rel="noopener">Open dashboard</a></div>':'')+(['bt','hi','jr','rk'].indexOf(cur)>=0?'<p class="dk-mut dk-disc">'+esc(window.deskDisclaimer())+'</p>':'');body.scrollTop=keep;setTag()}
const open=t=>{if(t)cur=t;$('askP')&&$('askP').classList.add('hidden');P.classList.remove('hidden');render()},shut=()=>P.classList.add('hidden');
window.deskOpen=open;window.deskRisk=()=>rt;
$('dkX').addEventListener('click',shut);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!P.classList.contains('hidden'))shut()});
const rail=$('railR');
if(rail){const b=document.createElement('button');b.className='rb';b.id='rDesk';b.title='Tools desk: backtest, signals, journal, alerts, risk tool, news, account';
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v12H4z"/><path d="M9 7V5h6v2"/><path d="M4 12h16"/></svg><small>Desk</small>';
  const h=$('rHelp');h?h.insertAdjacentElement('beforebegin',b):rail.appendChild(b);
  b.addEventListener('click',()=>P.classList.contains('hidden')?open():shut())}
const ab=$('askBtn');if(ab)ab.addEventListener('click',()=>P.classList.add('hidden'));
const ra=$('rAsk');if(ra)ra.addEventListener('click',()=>P.classList.add('hidden'));
$('dkTabs').addEventListener('click',e=>{const t=e.target.closest('[data-tab]');if(t){cur=t.dataset.tab;render()}});
const B=$('dkBody');
B.addEventListener('change',e=>{const t=e.target;
  if(t.dataset.bt){BT[t.dataset.bt]=Math.max(0,+t.value||0);render()}
  else if(t.dataset.pl){$(t.dataset.pl).value=t.value;$(t.dataset.pl).dispatchEvent(new Event('input',{bubbles:true}));if(rt)rtUpdate()}});
B.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t)return;const a=t.dataset.a,g=id=>$(id)&&$(id).value;
  if(a==='jfill'){const L=data[data.length-1],p=rt&&rt.pair===state.pair?{dir:rt.dir,px:rt.entry,SL:rt.sl,TP:rt.tp,lots:rtCalc().L}:(typeof plan!=='undefined'&&plan&&plan.dir?plan:null);
    $('dkj_pair').value=state.pair;if(p){$('dkj_side').value=p.dir>0?'buy':'sell';$('dkj_entry').value=p.px;$('dkj_sl').value=p.SL;$('dkj_tp').value=p.TP;if(p.lots)$('dkj_lots').value=p.lots}else if(L)$('dkj_entry').value=L.close}
  else if(a==='jadd'){const p=g('dkj_pair'),en=+g('dkj_entry'),sl=+g('dkj_sl'),tp=+g('dkj_tp'),side=g('dkj_side');
    if(!en||!sl||(side==='buy'?sl>=en:sl<=en)){note('Stop loss must be on the losing side of the entry');return}
    const L=J('fxjournal',[]);L.unshift({id:uid(),t:Date.now(),pair:p,side,entry:en,sl,tp:tp||null,lots:+g('dkj_lots')||0,note:g('dkj_note').slice(0,200),exit:null,u:Date.now()});W('fxjournal',L.slice(0,1000));render()}
  else if(a==='jclose'){const v=parseFloat((B.querySelector('[data-jx="'+t.dataset.id+'"]')||{}).value);if(!isFinite(v)){note('Enter the exit price first');return}
    const L=J('fxjournal',[]),x=L.find(z=>z.id===t.dataset.id);if(x){x.exit=v;x.u=Date.now();W('fxjournal',L)}render()}
  else if(a==='jdel'){if(!confirm('Delete this trade?'))return;const L=J('fxjournal',[]),x=L.find(z=>z.id===t.dataset.id);if(x){x.del=1;x.u=Date.now();W('fxjournal',L)}render()}
  else if(a==='aadd'){const p=g('dka_pair'),ty=g('dka_type'),v=+g('dka_val'),tf=g('dka_tf');
    if(window.Notification&&Notification.permission==='default')Notification.requestPermission();
    if(ty==='price'){if(!v){note('Enter a price');return}const ref=p===state.pair&&data.length?data[data.length-1].close:(tk[p]&&tk[p].p)||v;
      alerts[p]=alerts[p]||[];alerts[p].push({price:+v.toFixed(PAIRS[p].d),above:v>ref});saveAl();if(p===state.pair)drawAlerts()}
    else{if((ty==='rsi>'||ty==='rsi<')&&!(v>0&&v<100)){note('Enter an RSI level between 1 and 99');return}
      const R=J('fxrules',[]);if(live(R).length>=50){note('Alert limit reached (50). Remove one first');return}R.push({id:uid(),t:Date.now(),u:Date.now(),pair:p,type:ty,val:v,tf});W('fxrules',R)}render()}
  else if(a==='apdel'){alerts[t.dataset.p]=(alerts[t.dataset.p]||[]).filter(x=>String(x.price)!==t.dataset.v);saveAl();drawAlerts();render()}
  else if(a==='ardel'){const R=J('fxrules',[]),x=R.find(r=>r.id===t.dataset.id);if(x){x.del=1;x.u=Date.now();W('fxrules',R)}render()}
  else if(a==='rlong'||a==='rshort'){rtPlace(a==='rlong'?1:-1);shut()}
  else if(a==='rclear')rtClear();
  else if(a==='rjournal'){cur='jr';render();$('dkj_pair').value=rt.pair;$('dkj_side').value=rt.dir>0?'buy':'sell';$('dkj_entry').value=rt.entry;$('dkj_sl').value=rt.sl;$('dkj_tp').value=rt.tp;$('dkj_lots').value=rtCalc().L||0.01}
  else if(a==='hclear'){if(confirm('Clear all logged signals?')){const H=J('fxhist',[]);H.forEach(x=>{x.del=1;x.u=Date.now()});W('fxhist',H);render()}}
  else if(a==='nrefresh'){newsOk=null;render();loadNews()}
  else if(a==='syncnow'){(async()=>{try{await pull();sync={state:'ok',at:new Date()}}catch(x){sync={state:'err',msg:x.message||'failed'}}setTag();render()})()}
  else if(a==='signout'){(async()=>{try{await sb().auth.signOut()}catch(x){}location.replace('login.html')})()}});

/* ================= live / delayed / simulated badge ================= */
let lastT=0;
try{const _tf=tickFx;tickFx=function(){lastT=Date.now();return _tf.apply(this,arguments)}}catch(e){}
function badge(){
  let b=$('liveBadge');if(!b){const a=$('srcTag');if(!a)return;b=document.createElement('span');b.id='liveBadge';a.insertAdjacentElement('beforebegin',b)}
  const age=lastT?(Date.now()-lastT)/1000:null;let k,t,tip;
  if(prov==='sim'||demoT){k='sim';t='SIMULATED';tip='These prices are made up for demonstration. Do not trade on them.'}
  else if(prov==='alpha'){k='dly';t='DELAYED';tip='Alpha Vantage data is delayed and updates about once a minute.'}
  else if(prov==='idx'){k='dly';t='DELAYED';tip='Indicative index futures feed, refreshed every few seconds. It can lag or differ from your broker.'}
  else if(age==null){k='off';t='CONNECTING';tip='Waiting for the first live price.'}
  else if(age<8){k='live';t='LIVE';tip='Prices are streaming now from '+(prov==='kraken'?'Kraken':'Binance')+'. They can still differ from your broker.'}
  else{k='dly';t='DELAYED';tip='No new price for '+Math.round(age)+' seconds. The feed may be slow or the market quiet.'}
  if(b.dataset.k!==k+t){b.dataset.k=k+t;b.className='dk-live '+k;b.innerHTML='<i></i>'+t}
  b.title=tip}
window.deskDisclaimer=()=>'Generated '+new Date().toLocaleString([], {dateStyle:'medium',timeStyle:'short'})+' · Prices come from public market feeds (Binance or Kraken; US30 and NAS100 from an indicative futures feed) and can differ from your broker. Educational only. This is not financial advice, a recommendation or an offer to trade. Trading leveraged products carries a high risk of loss.';
try{const _m=mktRender;mktRender=function(){_m.apply(this,arguments);const e=$('mktBody');if(e)e.insertAdjacentHTML('beforeend','<p class="dk-mut" style="margin-top:14px">'+esc(window.deskDisclaimer())+'</p>')}}catch(e){}
setInterval(badge,1000);badge();
/* browser tab title shows the live market, like TradingView: "XAU/USD 2345.67 ▲ +0.40%" */
const baseTitle=document.title;
function tabTitle(){const p=$('price'),c=$('chg');if(!p||!c||!/\d/.test(p.textContent)){document.title=baseTitle;return}
  const m=(c.textContent||'').match(/\(([+\-−]?[\d.,]+%)\)/),pct=m?m[1].replace('−','-'):'',up=!/^[-−]/.test(pct);
  document.title=((prov==='sim'||demoT)?'[SIM] ':'')+state.pair+' '+p.textContent+(pct?(up?' ▲ ':' ▼ ')+pct.replace(/^\+?/,up?'+':'')  :'')}
setInterval(tabTitle,1000);tabTitle();

/* ---- start ---- */
loadNews();setInterval(loadNews,30*60000);setInterval(paintNews,30000);
let lastPair=state.pair;setInterval(()=>{if(lastPair!==state.pair){lastPair=state.pair;paintNews()}},800);
setTag();
})();
