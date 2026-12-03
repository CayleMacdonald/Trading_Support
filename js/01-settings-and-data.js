/* Settings and starting data: the list of markets (PAIRS), timeframes (TFS), chart tools, the saved state, fake demo data and the indicator maths. To add a market, start with PAIRS.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
const $=id=>document.getElementById(id);
if(!window.LightweightCharts){document.body.insertAdjacentHTML('afterbegin','<p style="padding:1rem;color:#E5566D">The charting library failed to load. Check your connection and reload.</p>');throw new Error('lightweight-charts missing')}
const PAIRS={'EUR/USD':{base:1.0862,d:5,vol:.005,seed:11},'USD/JPY':{base:149.35,d:3,vol:.006,seed:23},'GBP/USD':{base:1.2946,d:5,vol:.0055,seed:37},'XAU/USD':{base:2648.4,d:2,vol:.01,seed:51},'US30':{base:47000,d:1,vol:.008,seed:61},'NAS100':{base:25000,d:1,vol:.012,seed:73}};
const TFS={'M1':[60,300,'5 hours'],'M5':[300,288,'1 day'],'M15':[900,192,'2 days'],'M30':[1800,192,'4 days'],'H1':[3600,240,'10 days'],'H4':[14400,240,'40 days'],'5H':[18000,120,'25 days'],'D1':[86400,260,'1 year'],'W1':[604800,200,'4 years'],'MN1':[2592000,120,'10 years']};
const TFN={'M1':'1 minute · scalping and exact entry timing','M5':'5 minutes · short-term scalping and momentum bursts','M15':'15 minutes · intraday entries and short-term structure','M30':'30 minutes · intraday trend confirmation','H1':'1 hour · day-trading bias and intraday support / resistance','H4':'4 hours · swing setups and multi-day momentum','5H':'5 hours','D1':'Daily · overall trend direction and key levels','W1':'Weekly · macro trend direction and major zones','MN1':'Monthly · long-term cycles and position trading'};
const state={pair:'EUR/USD',tf:'H1',type:'candle',ind:{sma20:1,sma50:0,ema9:1,bb:0,sr:1,auto:0,sess:0,struct:1,engulf:1,hhll:0,ma:0,rsi:1}};
const TOOLS=[['candle','Candles'],['line','Line'],'|',['sma20','SMA 20','#facc15'],['sma50','SMA 50','#38bdf8'],['bb','Bollinger bands','#c084fc'],['sr','Support & resistance','#94a3b8'],['ema9','EMA 9','#d6467a'],['auto','Auto trend lines','#8b8fa8'],['sess','Sessions','#e9a14a'],['struct','BOS / CHoCH','#5b8def'],['engulf','Engulfing candles','#14b8a6'],['hhll','HH / HL / LH / LL','#7c8cf5'],['ma','Custom MA + smoothing','#2962FF'],['rsi','RSI','#fb923c']];

/* ---------- mock data ---------- */
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const gauss=r=>Math.sqrt(-2*Math.log(r()||1e-9))*Math.cos(6.2832*r());
function gen(pair,tf){
  const P=PAIRS[pair],[step,n]=TFS[tf],r=rng(P.seed*1000+n+step%97),sv=P.vol*Math.sqrt(step/86400),ph=r()*6.28,bias=(r()-.5)*sv*.24;
  const now=Math.floor(Date.now()/1000/step)*step,raw=[];let p=1;
  for(let i=0;i<n;i++){const o=p,c=o*(1+Math.sin(i/n*9+ph)*sv*.25+bias+gauss(r)*sv),w=Math.abs(gauss(r))*sv*.5;
    raw.push({time:now-(n-1-i)*step,open:o,high:Math.max(o,c)*(1+w),low:Math.min(o,c)*(1-w),close:c});p=c}
  const k=P.base/p,f=v=>+(v*k).toFixed(P.d);
  return raw.map(b=>({time:b.time,open:f(b.open),high:f(b.high),low:f(b.low),close:f(b.close)}));
}

/* ---------- indicators ---------- */
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
const smaOf=(d,n)=>d.map((b,i)=>i<n-1?{time:b.time}:{time:b.time,value:avg(d.slice(i-n+1,i+1).map(x=>x.close))});
function bollinger(d,n=20,k=2){const u=[],m=[],l=[];d.forEach((b,i)=>{if(i<n-1){[u,m,l].forEach(a=>a.push({time:b.time}));return}
  const w=d.slice(i-n+1,i+1).map(x=>x.close),mu=avg(w),sd=Math.sqrt(avg(w.map(x=>(x-mu)**2)));
  u.push({time:b.time,value:mu+k*sd});m.push({time:b.time,value:mu});l.push({time:b.time,value:mu-k*sd})});return{u,m,l}}
function rsiOf(d,n=14){const out=d.map(b=>({time:b.time}));let g=0,l=0;
  for(let i=1;i<d.length;i++){const ch=d[i].close-d[i-1].close,up=Math.max(ch,0),dn=Math.max(-ch,0);
    if(i<=n){g+=up/n;l+=dn/n}else{g=(g*(n-1)+up)/n;l=(l*(n-1)+dn)/n}
    if(i>=n)out[i].value=l===0?100:100-100/(1+g/l)}return out}

