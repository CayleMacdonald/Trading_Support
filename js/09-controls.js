/* Buttons, menus, themes, the right-hand panel, saving settings and starting the app.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- controls ---------- */
function fillTf(){const h=Object.keys(TFS).map(t=>`<button class="chip shrink-0 ${t===state.tf?'on':''}" data-tf="${t}" title="${TFN[t]}">${t}</button>`).join('');$('tfs').innerHTML=h;const b=$('tfs2');if(b)b.innerHTML=h}
function drawControls(){drawBar();syncInd();railSync();biasTick();
  drawTabs();
  fillTf();
  $('tools').innerHTML=TOOLS.map(t=>{
    if(t==='|')return'';
    const [k,n,c]=t,isType=k==='candle'||k==='line',on=isType?state.type===k:state.ind[k];
    return isType?`<button class="chip ${on?'on':''}" data-type="${k}">${n}</button>`
      :''}).join('');
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(!(d.pair||d.tf||d.type||d.ind||d.tool||d.act))return;
  if(d.pair){state.pair=d.pair;sel=null}else if(d.tf){state.tf=d.tf;sel=null}else if(d.type)state.type=d.type;else if(d.ind)state.ind[d.ind]^=1;else if(d.tool){tool=tool===d.tool?null:d.tool;first=null;drawBar();return}else if(d.act){if(d.act==='undo')(draws[key()]||[]).pop();else if(d.act==='delsel'){const L=draws[key()]||[];if(L[sel])L.splice(sel,1);sel=null}else if(d.act==='clearall'){if(Object.values(draws).some(l=>l.length)&&!confirm('Remove all drawings on every pair and timeframe, and reset the chart view?'))return;for(const k in draws)delete draws[k];tool=null;first=null;sel=null;drag=null;drawBar();mainC.priceScale('right').applyOptions({autoScale:true});mainC.timeScale().fitContent()}else draws[key()]=[];analyzeDraws();return}else if(d.del!==undefined){(draws[key()]||[]).splice(+d.del,1);sel=null;analyzeDraws();return}else if(d.selx!==undefined){sel=+d.selx;analyzeDraws();return}else return;
  load();
});
pollTabs();setInterval(pollTabs,3000);
try{$('key').value=localStorage.getItem('avkey')||''}catch(e){}
$('key').addEventListener('change',()=>{try{localStorage.setItem('avkey',$('key').value.trim())}catch(e){}cache.clear();load()});
$('refresh').addEventListener('click',()=>{cache.clear();load(true)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){tool=null;first=null;sel=null;drawBar();analyzeDraws()}if((e.key==='Delete'||e.key==='Backspace')&&sel!=null&&!/INPUT/.test(document.activeElement.tagName)){const L=draws[key()]||[];if(L[sel]){L.splice(sel,1);sel=null;analyzeDraws();e.preventDefault()}}});
requestAnimationFrame(function f(){if(!document.hidden)overlay();requestAnimationFrame(f)});
function setTheme(t,save){
  document.documentElement.classList.toggle('light',t==='light');$('themeBtn').textContent=t==='light'?'Soft dark':'Light';
  const L=t==='light',c=L?{txt:'#64748b',v:'#EEF1F6',h:'#E9EDF3',b:'#DDE3EB',x:'#94a3b8',lb:'#475569'}:{txt:'#a1a1aa',v:'#16161a',h:'#1c1c21',b:'#27272a',x:'#71717a',lb:'#3f3f46'};
  const o={layout:{textColor:c.txt},grid:{vertLines:{visible:false},horzLines:{color:c.h}},crosshair:{vertLine:{color:c.x,labelBackgroundColor:c.lb},horzLine:{color:c.x,labelBackgroundColor:c.lb}},rightPriceScale:{borderColor:c.b},timeScale:{borderColor:c.b}};
  mainC.applyOptions(o);rsiC.applyOptions(o);candle.applyOptions(L?{upColor:'#1C9B63',downColor:'#D23F58',wickUpColor:'#1C9B63',wickDownColor:'#D23F58'}:{upColor:'#2BB673',downColor:'#E5566D',wickUpColor:'#2BB673',wickDownColor:'#E5566D'});s20.applyOptions({color:L?'#b07800':'#facc15'});s50.applyOptions({color:L?'#2f80d1':'#38bdf8'});
  if(save){try{localStorage.setItem('fxtheme',t)}catch(e){}}}
$('themeBtn').addEventListener('click',()=>setTheme(document.documentElement.classList.contains('light')?'dark':'light',true));
{let t=null;try{t=localStorage.getItem('fxtheme')}catch(e){}setTheme(t||'light',false)}
$('mktBtn').addEventListener('click',()=>{$('mkt').classList.remove('hidden');if(!(mlog[state.pair]||[]).length)addLog();else mktRender()});
$('mktX').addEventListener('click',()=>$('mkt').classList.add('hidden'));
setInterval(()=>{const n=new Date(),k=n.getFullYear()+'-'+n.getMonth()+'-'+n.getDate()+'-'+n.getHours();if(n.getMinutes()===0&&k!==lastHr){lastHr=k;addLog()}},20000);
const saveInd=()=>{try{localStorage.setItem('fxind',JSON.stringify(state.ind))}catch(e){}};
function syncInd(){let n=0;document.querySelectorAll('.ind-cb').forEach(c=>{c.checked=!!state.ind[c.dataset.k];if(c.checked)n++});const m=PRE.find(p=>Object.keys(p[2]).every(k=>!!state.ind[k]===!!p[2][k]));if($('strat'))$('strat').value=m?m[0]:'custom';const b=$('indBtn');if(b)b.textContent='Indicators'+(n?' · '+n:'')}
const DESC={sma20:'20 SMA: average of the last 20 closes, shows the short trend',sma50:'50 SMA: slower average, shows the bigger trend',ema9:'9 EMA: fast average that reacts quickly to price',bb:'Bollinger bands: volatility envelope, touches show stretch',sr:'Support and resistance: levels where price reacted before',auto:'Auto trend lines: lines through recent swing lows and highs',sess:'Sessions: high and low of Asia, London and New York',struct:'BOS / CHoCH: breaks of market structure and changes of character',engulf:'Engulfing candles: a candle whose body covers the previous one',ma:'Custom MA: simple average with an optional smoothing line or Bollinger bands (settings below)',hhll:'HH / HL / LH / LL: labels each swing as higher or lower than the last of its kind',rsi:'RSI: momentum from 0 to 100; above 70 is stretched up, below 30 stretched down'};
const PRE=[['ema','Strategy: 9 EMA / 20 SMA',{ema9:1,sma20:1,sma50:0,struct:1,engulf:1,sr:1,bb:0,rsi:0}],['sma','Strategy: 20 / 50 SMA',{ema9:0,sma20:1,sma50:1,struct:0,engulf:1,sr:1,bb:1,rsi:1}],['smc','Strategy: Structure only',{ema9:0,sma20:0,sma50:0,struct:1,engulf:1,sr:1,bb:0,rsi:0}]];
function buildInd(){
  const items=TOOLS.filter(t=>t!=='|'&&t[0]!=='candle'&&t[0]!=='line');
  $('indWrap').innerHTML=`<button id="indBtn" class="chip" aria-haspopup="true" aria-expanded="false">Indicators</button>
   <div id="indMenu" class="hidden absolute right-0 top-full z-30 mt-1 w-[19rem] max-h-[60vh] overflow-y-auto rounded-xl border p-2 shadow-lg" style="background:var(--panel);border-color:var(--line)">
   <div class="grid grid-cols-2 gap-x-1">${items.map(([k,n,c])=>`<label title="${DESC[k]||''}" class="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs"><input type="checkbox" class="ind-cb" data-k="${k}"><i style="width:.55rem;height:.55rem;border-radius:50%;background:${c};display:inline-block"></i>${n}</label>`).join('')}</div>
   <button id="indNone" class="chip mt-1 w-full" style="min-height:30px;font-size:.78rem;justify-content:center">Hide all</button></div>`;
  $('indBtn').onclick=e=>{e.stopPropagation();const o=$('indMenu').classList.toggle('hidden');$('indBtn').setAttribute('aria-expanded',String(!o))};
  $('indMenu').onclick=e=>e.stopPropagation();
  $('indMenu').addEventListener('click',e=>{const b=e.target.closest('[data-pre]');if(!b)return;Object.assign(state.ind,PRE.find(p=>p[0]===b.dataset.pre)[2]);saveInd();syncInd();load()});
  $('indMenu').addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;state.ind[k]=e.target.checked?1:0;saveInd();load()});
  $('indNone').onclick=()=>{items.forEach(t=>state.ind[t[0]]=0);saveInd();syncInd();load()};
  document.addEventListener('click',()=>{$('indMenu').classList.add('hidden');$('indBtn').setAttribute('aria-expanded','false')});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('indMenu').classList.add('hidden')})}
try{Object.assign(state.ind,JSON.parse(localStorage.getItem('fxind')||'{}'))}catch(e){}
buildInd();syncInd();
$('gear').addEventListener('click',e=>{e.stopPropagation();const o=$('keyMenu').classList.toggle('hidden');$('gear').setAttribute('aria-expanded',String(!o))});
$('keyMenu').addEventListener('click',e=>e.stopPropagation());
document.addEventListener('click',()=>{$('keyMenu').classList.add('hidden');$('gear').setAttribute('aria-expanded','false')});
$('strat').addEventListener('change',e=>{const p=PRE.find(x=>x[0]===e.target.value);if(!p)return;Object.assign(state.ind,p[2]);saveInd();syncInd();load()});
try{const P=JSON.parse(localStorage.getItem('fxplan')||'{}');$('pAcc').value=P.acc||1000;$('pRisk').value=P.risk||1}catch(e){}
['pAcc','pRisk','pBrk'].forEach(id=>$(id).addEventListener('input',()=>{try{localStorage.setItem('fxplan',JSON.stringify({acc:$('pAcc').value,risk:$('pRisk').value}))}catch(e){}planRender()}));
$('pCopy').addEventListener('click',async()=>{if(!plan||!plan.txt)return;try{await navigator.clipboard.writeText(plan.txt)}catch(e){const t=document.createElement('textarea');t.value=plan.txt;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove()}$('pCopy').textContent='Copied';setTimeout(()=>$('pCopy').textContent='Copy plan',1500)});
try{if(!localStorage.getItem('fxtour'))$('tip').classList.remove('hidden')}catch(e){}
$('tipX').addEventListener('click',()=>{$('tip').classList.add('hidden');try{localStorage.setItem('fxtour','1')}catch(e){}});
try{const m=JSON.parse(localStorage.getItem('fxopen')||'{}');['dTrend','drawAI','dBias'].forEach(id=>{if(m[id])$(id).open=true})}catch(e){}
document.addEventListener('toggle',e=>{const d=e.target;if(d.tagName==='DETAILS'&&d.id){try{const m=JSON.parse(localStorage.getItem('fxopen')||'{}');m[d.id]=d.open?1:0;localStorage.setItem('fxopen',JSON.stringify(m))}catch(x){}}},true);
document.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||e.ctrlKey||e.metaKey)return;const k=e.key,tf=Object.keys(TFS);
  if(/^[0-9]$/.test(k)&&tf[k==='0'?9:k-1]){state.tf=tf[k==='0'?9:k-1];sel=null;load()}else if(k==='t'||k==='T'){tool=tool==='trend'?null:'trend';first=null;drawBar()}
  else if(k==='h'||k==='H'){tool=tool==='hline'?null:'hline';first=null;drawBar()}else if(k==='i'||k==='I')openFly('pI');else if(k==='a'||k==='A')$('mktBtn').click();});
sessBar();setInterval(sessBar,30000);planRender();startPoll();
$('pairBtn').addEventListener('click',e=>{e.stopPropagation();$('pairMenu').classList.toggle('hidden')});
document.addEventListener('click',()=>$('pairMenu').classList.add('hidden'));
/* ---- workspace wiring ---- */
{const tb=$('tfs').parentNode.parentNode;const t2=document.createElement('div');t2.id='tfs2';t2.className='flex flex-wrap gap-1.5';$('pT').append(t2);const h=document.createElement('h3');h.textContent='Chart type';$('pT').append(h,$('tools'));
 $('pI').append($('strat'),$('indMenu'));$('pD').append($('draw').parentNode);
 /* timeframes stay visible above the chart (always), with a copy in the Time panel */
 tb.style.display='block';tb.children[1].style.display='none';const tf=$('tfs');tf.style.cssText='overflow-x:auto;flex-wrap:nowrap;max-width:100%;scrollbar-width:none';tf.classList.add('scroll-x');tf.parentNode.style.cssText='display:block;max-width:100%';fillTf()}
const railSync=()=>{$('rTf').textContent=state.tf};
function closeFly(){$('fly').classList.add('hidden');$('fly').dataset.cur='';document.querySelectorAll('[data-fly]').forEach(b=>b.classList.remove('on'))}
function openFly(id){const f=$('fly'),same=!f.classList.contains('hidden')&&f.dataset.cur===id;if(same){closeFly();return}
  document.querySelectorAll('.fp').forEach(x=>x.classList.toggle('on',x.id===id));f.classList.remove('hidden');f.dataset.cur=id;document.querySelectorAll('[data-fly]').forEach(b=>b.classList.toggle('on',b.dataset.fly===id))}
document.querySelectorAll('[data-fly]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openFly(b.dataset.fly)}));
document.addEventListener('click',e=>{if($('fly').classList.contains('hidden'))return;if(e.target.closest('[data-tf]')||!e.target.closest('#fly'))closeFly()});
function sideToggle(){const c=$('mainRow').classList.toggle('noside');$('sideTog').textContent=c?'‹':'›';try{localStorage.setItem('fxside',c?'0':'1')}catch(e){}}
$('sideTog').addEventListener('click',sideToggle);$('rAI').addEventListener('click',sideToggle);
$('rMkt').addEventListener('click',()=>$('mktBtn').click());
$('rPlan').addEventListener('click',()=>{if($('mainRow').classList.contains('noside'))sideToggle();$('plan').scrollIntoView({block:'center'})});
{let v=null;try{v=localStorage.getItem('fxside')}catch(e){}if(v?v==='0':innerWidth<1024){$('mainRow').classList.add('noside');$('sideTog').textContent='‹'}}
railSync();
{const d=document.createElement('div');d.className='mt-3 text-xs';
 d.innerHTML=`<h3>Custom MA settings</h3><div class="grid grid-cols-2 gap-2"><label>Length<input id="maLen" type="number" min="1" class="pin"></label><label>Smoothing<select id="maTy" class="pin">${['None','SMA','SMA + Bollinger Bands','EMA','SMMA (RMA)','WMA'].map(x=>`<option>${x}</option>`).join('')}</select></label><label>Smooth length<input id="maSl" type="number" min="1" class="pin"></label><label>BB StdDev<input id="maMu" type="number" step="0.5" min="0.1" class="pin"></label></div>`;
 $('pI').append(d);const M=CFG.ma;$('maLen').value=M.len;$('maTy').value=M.type;$('maSl').value=M.slen;$('maMu').value=M.mult;
 d.addEventListener('change',()=>{M.len=Math.max(1,+$('maLen').value||9);M.type=$('maTy').value;M.slen=Math.max(1,+$('maSl').value||14);M.mult=+$('maMu').value||2;try{localStorage.setItem('fxma',JSON.stringify(M))}catch(e){}paint(true)})}
document.addEventListener('toggle',e=>{if(e.target.id==='dBias'&&e.target.open)refreshBias()},true);
setInterval(()=>{const d=$('dBias');if(d&&d.open)refreshBias()},60000);
$('netTest').addEventListener('click',async()=>{
  const o=$('netOut'),L=[],show=()=>{o.innerHTML=L.map(x=>`<div class="${x[0]?'up':'down'}">${x[0]?'✔':'✘'} ${x[1]}</div>`).join('')},cl=/claude/i.test(location.hostname);
  L.push([!cl,'Page: '+location.protocol+'//'+(location.hostname||'local file')+(cl?' (the claude.ai preview blocks live data, open the downloaded file)':'')]);show();
  try{const r=await fetch('https://data-api.binance.vision/api/v3/ping');L.push([r.ok,'Binance REST ping: HTTP '+r.status])}catch(e){L.push([false,'Binance REST ping: '+e.message])}show();
  try{const sym=BIN[state.pair]||'EURUSDT',r=await fetch('https://data-api.binance.vision/api/v3/klines?symbol='+sym+'&interval=1m&limit=2'),j=await r.json();L.push([Array.isArray(j)&&j.length>0,'Candles for '+sym+': '+(Array.isArray(j)?j.length+' received':JSON.stringify(j).slice(0,80))])}catch(e){L.push([false,'Candles: '+e.message])}show();
  try{const r=await fetch(KAPI+'Time'),j=await r.json();L.push([r.ok&&!(j.error&&j.error.length),'Kraken REST: HTTP '+r.status])}catch(e){L.push([false,'Kraken REST: '+e.message])}show();
  for(const h of WSH){const ok=await new Promise(res=>{let w;const t=setTimeout(()=>{try{w.close()}catch(e){}res('timed out after 5 s')},5000);try{w=new WebSocket(h+'/ws/btcusdt@trade');w.onopen=()=>{clearTimeout(t);w.close();res(true)};w.onerror=()=>{clearTimeout(t);res('blocked or refused')}}catch(e){clearTimeout(t);res(e.message)}});
    L.push([ok===true,'Live stream '+h.replace('wss://','')+': '+(ok===true?'connected':ok)]);show()}});
const openLegal=()=>$('legal').classList.remove('hidden');
$('legalBtn').addEventListener('click',openLegal);$('legalX').addEventListener('click',()=>$('legal').classList.add('hidden'));
document.addEventListener('click',e=>{if(e.target.id==='legalLink'||e.target.id==='riskLegal')openLegal()});
try{if(!localStorage.getItem('fxrisk'))$('risk').classList.remove('hidden')}catch(e){}
$('riskOk').addEventListener('click',()=>{$('risk').classList.add('hidden');try{localStorage.setItem('fxrisk','1')}catch(e){}});
{let n=0;const t=setInterval(()=>{if(window.gdfxUser){const b=$('signOut');b.classList.remove('hidden');b.title='Signed in as '+((gdfxUser.user_metadata&&gdfxUser.user_metadata.username)||gdfxUser.email);b.onclick=async()=>{await gdfxAuth.auth.signOut();location.replace('login.html')};clearInterval(t)}else if(++n>40)clearInterval(t)},250)}
let lastSg='',pver=0,dver=0,ptm=0,maOn=false;
$('goLive').addEventListener('click',()=>mainC.timeScale().scrollToRealTime());
mainC.timeScale().subscribeVisibleLogicalRangeChange(r=>{$('goLive').classList.toggle('hidden',!(r&&data.length&&r.to<data.length-3))});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data.length)paint(true)});
