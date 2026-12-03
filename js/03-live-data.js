/* Gets prices: Binance, Kraken, Alpha Vantage and the index feed, with caching and fallbacks. Candles are loaded here.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- live data ---------- */
const BIN={'EUR/USD':'EURUSDT','GBP/USD':'GBPUSDT','XAU/USD':'PAXGUSDT'};
const BI={'M1':'1m','M5':'5m','M15':'15m','M30':'30m','H1':'1h','H4':'4h','5H':'1h','D1':'1d','W1':'1w','MN1':'1M'};
const AVI={'M1':'1min','M5':'5min','M15':'15min','M30':'30min','H1':'60min','H4':'60min','5H':'60min'},AVN={'M1':300,'M5':288,'M15':192,'M30':192,'H1':240,'H4':240,'5H':120,'D1':260,'W1':200,'MN1':120};
/* Providers: Binance (crypto-quoted proxies) -> Kraken (real EUR/USD, GBP/USD, USD/JPY spot, PAXG gold) -> Alpha Vantage (delayed). */
const KR={'EUR/USD':'EURUSD','GBP/USD':'GBPUSD','USD/JPY':'USDJPY','XAU/USD':'PAXGUSD'},KW={'EUR/USD':'EUR/USD','GBP/USD':'GBP/USD','USD/JPY':'USD/JPY','XAU/USD':'PAXG/USD'};
const KMIN={'1m':1,'1w':10080,'5m':5,'15m':15,'30m':30,'1h':60,'4h':240,'1d':1440},DV='https://data-api.binance.vision',KAPI='https://api.kraken.com/0/public/';
const IDX={'US30':1,'NAS100':1},IDXM={'M1':['1m','5d',0],'M5':['5m','5d',0],'M15':['15m','1mo',0],'M30':['30m','1mo',0],'H1':['60m','3mo',0],'H4':['60m','6mo',14400],'5H':['60m','3mo',18000],'D1':['1d','2y',0],'W1':['1wk','5y',0],'MN1':['1mo','10y',0]};
let prov='binance',noBin=false,idxLast=0,idxOpen=true;
const cache=new Map();let seq=0;
let lastRaw=null,rawH=null;
const agg=(b,s)=>{const m=new Map();b.forEach(x=>{const t=Math.floor(x.time/s)*s,c=m.get(t);c?(c.high=Math.max(c.high,x.high),c.low=Math.min(c.low,x.low),c.close=x.close):m.set(t,{time:t,open:x.open,high:x.high,low:x.low,close:x.close})});return[...m.values()].sort((a,b)=>a.time-b.time)};
async function getJSON(u,ms){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||3500);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){throw e.name==='AbortError'?new Error('Network timeout'):e}finally{clearTimeout(t)}}
const firstOk=ps=>new Promise((res,rej)=>{let n=ps.length,er;ps.forEach(p=>p.then(res,e=>{er=e;if(--n===0)rej(er)}))});
/* hedged request: start A now; if A is slow (>ms) or fails, start B too; first success wins */
const hedge=(a,b,ms)=>new Promise((res,rej)=>{let started=false,fails=0,er;const bad=e=>{er=e;if(++fails>=2)rej(er);else go()},go=()=>{if(started)return;started=true;clearTimeout(t);b().then(res,bad)},t=setTimeout(go,ms);a().then(res,bad)});
const monthlyAgg=b=>{const m=new Map();b.forEach(x=>{const d=new Date(x.time*1000),t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)/1000,o=m.get(t);o?(o.high=Math.max(o.high,x.high),o.low=Math.min(o.low,x.low),o.close=x.close):m.set(t,{time:t,open:x.open,high:x.high,low:x.low,close:x.close})});return[...m.values()]};
async function krk(pair,iv,limit){if(iv==='1M')return monthlyAgg(await krk(pair,'1d',720)).slice(-(limit||120));const j=await getJSON(KAPI+'OHLC?pair='+KR[pair]+'&interval='+KMIN[iv]);
  if(j.error&&j.error.length)throw new Error(j.error[0]);const rows=j.result[Object.keys(j.result).find(k=>k!=='last')];
  if(!rows||!rows.length)throw new Error('No Kraken data');return rows.map(k=>({time:+k[0],open:+k[1],high:+k[2],low:+k[3],close:+k[4]})).slice(-(limit||720))}
async function klines(pair,iv,limit){
  if(prov!=='kraken'&&!noBin&&BIN[pair]){try{const q=`/api/v3/klines?symbol=${BIN[pair]}&interval=${iv}&limit=${limit}`;let j;
    j=await firstOk([getJSON(DV+q),getJSON('https://api.binance.com'+q)]);
    return j.map(k=>({time:Math.floor(k[0]/1000),open:+k[1],high:+k[2],low:+k[3],close:+k[4]}))}catch(e){if(!KR[pair])throw e}}
  return krk(pair,iv,limit)}
async function idxBars(pair,tf){const m=IDXM[tf],j=await getJSON('/api/quote?s='+pair+'&i='+m[0]+'&r='+m[1],8000);
  if(!j.bars||j.bars.length<30)throw new Error('Index feed returned no data');let b=j.bars;if(m[2])b=agg(b,m[2]);const out=b.slice(-TFS[tf][1]);out.raw=null;return out}
async function kraken(pair,tf){const hb=await krk(pair,BI[tf],720),out=tf==='5H'?agg(hb,18000).slice(-TFS[tf][1]):hb.slice(-TFS[tf][1]);out.raw=tf==='5H'?hb:null;return out}
async function binance(pair,tf){
  const q=`/api/v3/klines?symbol=${BIN[pair]}&interval=${BI[tf]}&limit=${tf==='5H'?TFS[tf][1]*5+4:TFS[tf][1]}`;let j;
  j=await firstOk([getJSON(DV+q),getJSON('https://api.binance.com'+q)]);
  const hb=j.map(k=>({time:Math.floor(k[0]/1000),open:+k[1],high:+k[2],low:+k[3],close:+k[4]})),out=tf==='5H'?agg(hb,18000).slice(-TFS[tf][1]):hb;out.raw=tf==='5H'?hb:null;return out;
}
async function alpha(pair,tf,key){
  const [f,t]=pair.split('/'),iv=AVI[tf];
  const j=await getJSON(`https://www.alphavantage.co/query?function=${iv?'FX_INTRADAY':tf==='W1'?'FX_WEEKLY':tf==='MN1'?'FX_MONTHLY':'FX_DAILY'}&from_symbol=${f}&to_symbol=${t}${iv?'&interval='+iv:''}&outputsize=full&apikey=${encodeURIComponent(key)}`,10000);
  const k=Object.keys(j).find(x=>x.startsWith('Time Series'));
  if(!k)throw new Error(j.Note||j.Information||j['Error Message']||'No data returned');
  const ab=Object.entries(j[k]).map(([d,v])=>({time:Date.parse(d.replace(' ','T')+'Z')/1000,open:+v['1. open'],high:+v['2. high'],low:+v['3. low'],close:+v['4. close']})).sort((a,b)=>a.time-b.time);return (tf==='5H'?agg(ab,18000):tf==='H4'?agg(ab,14400):ab).slice(-AVN[tf]);
}
const cid=(pair,tf)=>[pair,tf,!!BIN[pair],noBin].join('|');
async function fetchBars(pair,tf,noAlpha){
  const key=$('key').value.trim(),bin=!!BIN[pair],id=cid(pair,tf),c=cache.get(id);
  if(c&&Date.now()-c.t<(c.live?15000:300000))return c;
  let bars=null,src='';
  const B=()=>binance(pair,tf).then(x=>[x,'Binance']),K=()=>kraken(pair,tf).then(x=>[x,'Kraken']);
  if(IDX[pair]){try{bars=await idxBars(pair,tf);src='Futures feed'}catch(e){throw new Error('Index feed unreachable: '+e.message+' (network, or the /api/quote function is not deployed)')}}
  else{try{[bars,src]=bin&&!noBin?(KR[pair]?await hedge(B,K,900):await B()):(KR[pair]?await K():[null,'']) }catch(e){bars=null}}
  if(!bars&&!bin&&!IDX[pair]&&key&&!noAlpha){bars=await alpha(pair,tf,key);src='Alpha Vantage'}
  if(!bars){if(!bin&&!key&&!KR[pair]&&!IDX[pair])throw new Error(pair+' needs a free Alpha Vantage key. Paste it above.');throw new Error('Binance and Kraken are both unreachable (network)')}
  if(bars.length<(tf==='MN1'?18:60))throw new Error('Not enough bars returned');
  const r={bars,src,t:Date.now(),raw:bars.raw||null,live:src!=='Alpha Vantage'};cache.set(id,r);return r;
}
function showR(r){const st=$('status');
  data=r.bars;rawH=r.raw?Object.fromEntries(r.raw.map(h=>[h.time,h])):null;st.style.color='var(--up)';const bn=r.live;prov=r.src==='Kraken'?'kraken':r.src==='Binance'?'binance':r.src==='Futures feed'?'idx':'alpha';st.textContent=(bn?'Live · ':'Delayed · ')+r.src+' · '+new Date(r.t).toLocaleTimeString()+(bn?'':' · press Refresh for the latest · history '+Math.round((r.bars[r.bars.length-1].time-r.bars[0].time)/86400)+' days');demoOff();sync(bn);setSrc(bn?(prov==='idx'?'Futures feed · polled':r.src+' live'):'Alpha Vantage delayed',0);if(bn&&ws&&ws.readyState===1&&prov!=='idx')live('● Streaming · '+r.src+' · real time','var(--up)')}
let pfDone='';
function prefetch(){const k=state.tf;if(pfDone===k)return;pfDone=k;Object.keys(PAIRS).filter(p=>p!==state.pair&&(BIN[p]||KR[p]||IDX[p])).forEach((p,i)=>setTimeout(()=>{if(!document.hidden)fetchBars(p,k,true).catch(()=>{})},700+i*600))}
async function load(keep){
  const my=++seq,st=$('status'),c0=cache.get(cid(state.pair,state.tf));let shown=null;
  if(c0&&c0.live&&Date.now()-c0.t<600000){shown=c0;showR(c0);paint(keep)}   /* instant: show cached bars, refresh below */
  try{const r=await fetchBars(state.pair,state.tf);if(my!==seq)return;
    if(r===shown){setTimeout(prefetch,800);return}
    showR(r);setTimeout(prefetch,800)}
  catch(e){if(my!==seq)return;if(shown){st.textContent='Showing last loaded data, refresh failed: '+e.message;st.style.color='var(--down)';return}
    data=gen(state.pair,state.tf);keep=false;prov='sim';unsub();setSrc('Simulated · do not trade',1);demoOn();
    st.textContent=/claude/i.test(location.hostname)?'This is the claude.ai preview, which blocks live data. Download the file and open it from your computer for live prices. Showing simulated demo ticks, not real prices.':'Live data unavailable ('+(/fetch|network|timeout/i.test(e.message)?'Binance and Kraken are unreachable on this network, they may be blocked':e.message)+'). Showing simulated demo ticks, not real prices.';st.style.color='var(--down)'}
  paint(shown?true:keep);
}


