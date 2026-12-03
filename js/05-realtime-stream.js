/* Live price streaming (Binance and Kraken WebSockets) and the polling fallback.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- real-time stream (Binance WebSocket) ---------- */
let ws=null,subKey='',hi=0,pend=0;const WSH=['wss://stream.binance.com:9443','wss://data-stream.binance.vision'];
const live=(t,c)=>{const s=$('status');s.textContent=t;s.style.color=c};
function unsub(){subKey='';if(ws){ws.onclose=null;ws.close();ws=null}}
function sync(on){if(!on){unsub();return}const k=state.pair+'|'+state.tf+'|'+prov;if(k===subKey&&ws)return;unsub();subKey=k;wsOpen(k)}
function wsOpenK(k){
  const w=new WebSocket('wss://ws.kraken.com/v2'),sy=[KW[state.pair]],ivm=KMIN[BI[state.tf]];ws=w;
  w.onopen=()=>{retry=250;lastMsg=performance.now();backfill();
    w.send(JSON.stringify({method:'subscribe',params:{channel:'trade',symbol:sy,snapshot:false}}));
    if(ivm)w.send(JSON.stringify({method:'subscribe',params:{channel:'ohlc',symbol:sy,interval:ivm}}));
    live('● Streaming · Kraken · real time','var(--up)')};
  w.onmessage=e=>{lastMsg=performance.now();let m;try{m=JSON.parse(e.data)}catch(x){return}
    if(m.channel==='trade'&&m.data){m.data.forEach(t=>tick(+t.price))}
    else if(m.channel==='ohlc'&&m.data){m.data.forEach(x=>{const t=Math.floor(Date.parse(x.interval_begin)/1000);if(t)feed({time:t,open:+x.open,high:+x.high,low:+x.low,close:+x.close})})}};
  w.onclose=()=>{if(subKey!==k)return;live('Stream dropped, reconnecting…','var(--down)');retry=Math.min(retry*2,8000);setTimeout(()=>{if(subKey===k)wsOpen(k)},retry)}}
let wsFail=0;
function idxStart(k){
  const pair=state.pair;let busy=0;
  const go=async()=>{if(document.hidden||busy||subKey!==k)return;busy=1;
    try{const j=await getJSON('/api/quote?s='+pair+'&live=1',4000);if(subKey!==k)return;lastMsg=performance.now();const p=+j.p,fresh=Date.now()/1000-j.t<300;idxOpen=fresh;
      if(p>0){if(fresh)tickIdx(p);live(fresh?'● Futures feed · polled every 1.5 s · indicative, may lag':'Market closed · last price '+fmt(p)+' · '+new Date(j.t*1000).toLocaleString(),fresh?'var(--up)':'var(--mut)')}}
    catch(e){if(subKey===k)live('Index feed unreachable. Check your connection, then press Refresh.','var(--down)')}finally{busy=0}};
  const t=setInterval(go,1500);ws={readyState:1,close(){clearInterval(t)}};go()}
function tickIdx(p){const L=data[data.length-1];if(!L)return;const st=TFS[state.tf][0],now=Math.floor(Date.now()/1000);
  if(st<86400&&now>=L.time+st){const n=Math.floor((now-L.time)/st);applyBar({time:L.time+n*st,open:p,high:p,low:p,close:p})}
  else applyBar({time:L.time,open:L.open,high:Math.max(L.high,p),low:Math.min(L.low,p),close:p})}
function wsOpen(k){
  if(prov==='idx')return idxStart(k);
  if(prov==='kraken')return wsOpenK(k);
  const w=new WebSocket(`${WSH[hi%2]}/stream?streams=${BIN[state.pair].toLowerCase()}@kline_${BI[state.tf]}/${BIN[state.pair].toLowerCase()}@aggTrade`);ws=w;
  w.onopen=()=>{wsFail=0;retry=250;lastMsg=performance.now();backfill();live('● Streaming · Binance · real time','var(--up)')};
  w.onmessage=e=>{lastMsg=performance.now();const m=JSON.parse(e.data),d=m.data||m;
    if(d.e==='aggTrade'){tick(+d.p);return}
    const x=d.k;if(x)feed({time:Math.floor(x.t/1000),open:+x.o,high:+x.h,low:+x.l,close:+x.c})};
  w.onclose=()=>{if(subKey!==k)return;hi++;if(++wsFail>=4&&KR[state.pair]&&!noBin){noBin=true;wsFail=0;subKey='';cache.clear();load();return}live('Stream dropped, reconnecting… (Refresh loads the latest bars)','var(--down)');retry=Math.min(retry*2,8000);setTimeout(()=>{if(subKey===k)wsOpen(k)},retry)}}
let lastMsg=0,retry=250;
async function backfill(){try{(await klines(state.pair,BI[state.tf],state.tf==='5H'?6:3)).forEach(feed)}catch(e){}}
/* candle-close countdown + live pulse (updates 4x a second, text only) */
setInterval(()=>{if(document.hidden)return;const L=data[data.length-1],d=$('cdDot'),t=$('cdT');if(!L||!d||!t)return;
  const endT=state.tf==='MN1'?(d=>Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)/1000)(new Date(L.time*1000)):L.time+TFS[state.tf][0],left=Math.max(0,endT-Math.floor(Date.now()/1000)),m=Math.floor(left/60),h=Math.floor(m/60),f=n=>String(n).padStart(2,'0');
  t.textContent=TFS[state.tf][0]>=86400?(left>=86400?Math.floor(left/86400)+'d '+f(h%24)+'h':f(h)+':'+f(m%60)+':'+f(left%60)):(h?f(h)+':':'')+f(m%60)+':'+f(left%60);
  const live=ws&&ws.readyState===1&&(prov==='binance'||prov==='kraken'||(prov==='idx'&&idxOpen)),age=performance.now()-lastMsg;
  d.style.background=!live?'var(--mut)':age<3000?'var(--up)':'#d9a441';d.style.opacity=live&&age<3000&&Math.floor(Date.now()/500)%2?'.45':'1'},250);
setInterval(()=>{if(document.hidden||!ws||ws.readyState!==1||prov==='alpha'||prov==='sim'||prov==='idx')return;if(performance.now()-lastMsg>6000){try{ws.close()}catch(e){}}},2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(prov==='binance'||prov==='kraken')){if(!ws||ws.readyState!==1){retry=250;if(ws){ws.onclose=null;try{ws.close()}catch(e){}}ws=null;const k=subKey;if(k)wsOpen(k)}else backfill()}});
function applyBar(b){
  const L=data[data.length-1];if(!L||b.time<L.time)return;
  if(b.time===L.time)data[data.length-1]=b;else data.push(b);
  candle.update(b);area.update({time:b.time,value:b.close});$('price').textContent=fmt(b.close);checkAlerts(b.close);tickFx(b.close);
  if(!pend)pend=setTimeout(()=>{pend=0;if(document.hidden)return;const t=performance.now();paint(true);ptm=performance.now()-t},Math.max(400,ptm*8))}

