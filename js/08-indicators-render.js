/* Indicator panels and the main drawing of everything on the chart (the paint function).
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- v6: combined indicator modules ---------- */
const CFG={pivot:10,merge:0.05,ma:{len:9,type:'None',slen:14,mult:2}};   // pivot = fractal length for HH/LL and BOS/CHoCH; merge = % of price for label merging
try{Object.assign(CFG.ma,JSON.parse(localStorage.getItem('fxma')||'{}'))}catch(e){}
let hhL=[];
const mA=ln('#2962FF'),mSm=ln('#E0B04A'),mU=ln('#2BB673'),mL=ln('#2BB673');
const smaA=(a,n)=>a.map((_,i)=>{if(i<n-1)return null;let s=0;for(let j=i-n+1;j<=i;j++){if(a[j]==null)return null;s+=a[j]}return s/n});
const emaA=(a,n)=>{const k=2/(n+1);let e=null;return a.map(v=>{if(v==null)return null;e=e==null?v:v*k+e*(1-k);return e})};
const rmaA=(a,n)=>{let e=null;return a.map(v=>{if(v==null)return null;e=e==null?v:(e*(n-1)+v)/n;return e})};
const wmaA=(a,n)=>a.map((_,i)=>{if(i<n-1)return null;let s=0,w=0;for(let j=0;j<n;j++){const v=a[i-j];if(v==null)return null;s+=v*(n-j);w+=n-j}return s/w});
function maPaint(d){if(!state.ind.ma){if(maOn){[mA,mSm,mU,mL].forEach(x=>x.setData([]));maOn=false}return}maOn=true;
  const M=CFG.ma,T=d.map(b=>b.time),ser=a=>a.map((v,i)=>v==null?{time:T[i]}:{time:T[i],value:v}),base=smaA(d.map(b=>b.close),M.len),on=state.ind.ma&&M.type!=='None';
  mA.setData(state.ind.ma?ser(base):[]);let sm=[],u=[],l=[];
  if(on){sm=({'SMA':smaA,'SMA + Bollinger Bands':smaA,'EMA':emaA,'SMMA (RMA)':rmaA,'WMA':wmaA})[M.type](base,M.slen);
    if(M.type==='SMA + Bollinger Bands'){const sd=base.map((_,i)=>{if(i<M.slen-1||sm[i]==null)return null;const w=base.slice(i-M.slen+1,i+1);if(w.some(x=>x==null))return null;const mu=w.reduce((a,b)=>a+b,0)/w.length;return Math.sqrt(w.reduce((a,b)=>a+(b-mu)**2,0)/w.length)*M.mult});
      u=sm.map((v,i)=>v==null||sd[i]==null?null:v+sd[i]);l=sm.map((v,i)=>v==null||sd[i]==null?null:v-sd[i])}}
  mSm.setData(on?ser(sm):[]);mU.setData(u.length?ser(u):[]);mL.setData(l.length?ser(l):[])}
function hhll(d,k){const{H,L}=swings(d,k),out=[];let lh=null,ll=null;
  H.map(x=>({...x,hi:1})).concat(L.map(x=>({...x,hi:0}))).sort((a,b)=>a.i-b.i).forEach(x=>{
    if(x.hi){const bull=lh==null||x.price>lh;out.push({time:x.time,price:x.price,t:bull?'HH':'LH',bull,hi:1});lh=x.price}
    else{const bull=ll==null||x.price>ll;out.push({time:x.time,price:x.price,t:bull?'HL':'LL',bull,hi:0});ll=x.price}});return out}
function drawHH(ts,se){if(!state.ind.hhll)return;cx.font='10px Figtree, sans-serif';cx.textAlign='center';
  hhL.slice(-60).forEach(p=>{const x=ts.timeToCoordinate(p.time),y=se.priceToCoordinate(p.price);if(x==null||y==null)return;cx.fillStyle=p.bull?'#2BB673':'#E5566D';cx.fillText(p.t,x,p.hi?y-6:y+14)});cx.textAlign='start'}
// sessions follow each city's own clock (daylight saving included); times are minutes after local midnight
const SESSDEF=[['Asia',0,540,'Asia/Tokyo','#2962FF'],['London',480,1020,'Europe/London','#F23645'],['New York',480,1020,'America/New_York','#089981']],tzF={},lmC={};
function localMin(tz,t){const k=tz+Math.floor(t/60);if(lmC[k]!=null)return lmC[k];const f=tzF[tz]||(tzF[tz]=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})),p=f.formatToParts(new Date(t*1000));
  return lmC[k]=(+p.find(x=>x.type==='hour').value)*60+(+p.find(x=>x.type==='minute').value)}
function sessLevels(d){
  if(!d.length||TFS[state.tf][0]>=86400)return[];const out=[];
  SESSDEF.forEach(([n,a,b,tz,c])=>{const runs=[];let cur=null;
    d.forEach(x=>{const m=localMin(tz,x.time);if(m>=a&&m<b){if(!cur){cur={t1:x.time,hi:x.high,lo:x.low};runs.push(cur)}else{cur.hi=Math.max(cur.hi,x.high);cur.lo=Math.min(cur.lo,x.low)}}else cur=null});
    runs.slice(-2).forEach((r,i,arr)=>{const prev=arr.length===2&&i===0,f=prev?' (prev)':'';out.push({price:r.hi,text:n+' High'+f,c,t1:r.t1,prev},{price:r.lo,text:n+' Low'+f,c,t1:r.t1,prev})})});
  const day=Math.floor(d[d.length-1].time/86400),pb=d.filter(x=>Math.floor(x.time/86400)===day-1),t0=(d.find(x=>Math.floor(x.time/86400)===day)||d[d.length-1]).time;
  if(pb.length)out.push({price:Math.max(...pb.map(x=>x.high)),text:'PDH',c:'#8892a6',t1:t0,prev:false},{price:Math.min(...pb.map(x=>x.low)),text:'PDL',c:'#8892a6',t1:t0,prev:false});
  return out}
// multi-timeframe bias: last candle versus its open and the 50 EMA. DXY is not available, so the USD column is the inverse of EUR/USD (GBP/USD when EUR/USD is selected)
const BTF=[['5m','5m'],['15m','15m'],['30m','30m'],['1H','1h'],['4H','4h'],['1D','1d']];let biasKey='';
const emaNum=(a,n)=>{const k=2/(n+1);let e=a[0];for(let i=1;i<a.length;i++)e=a[i]*k+e*(1-k);return e};
const biasFor=pair=>Promise.all(BTF.map(async([,iv])=>{const j=await klines(pair,iv,100);
  const c=j.map(k=>k.close),o=j[j.length-1].open,l=c[c.length-1],sc=(l>o?1:-1)+(l>emaNum(c,50)?1:-1);return sc>=1?1:sc<=-1?-1:0}));
async function refreshBias(){
  const b=$('biasBody'),p=state.pair;biasKey=p;
  if(!BIN[p]&&!KR[p]){b.innerHTML='<span class="text-zinc-400">The multi-timeframe bias uses the forex and gold feeds, so it is not available for '+p+'. Use Ask AI for a full read.</span>';return}
  b.innerHTML='<span class="text-zinc-400">Loading…</span>';
  try{const alt=p==='EUR/USD'?'GBP/USD':'EUR/USD',[g,u]=await Promise.all([biasFor(p),biasFor(alt)]);if(biasKey!==p)return;const d=u.map(v=>-v),W=['BEAR','NEUT','BULL'],cl=v=>v>0?'up':v<0?'down':'text-zinc-300',al=(g[3]===1&&d[3]===-1)||(g[3]===-1&&d[3]===1);
    b.innerHTML=`<div class="grid grid-cols-3 gap-y-1"><b class="text-zinc-400">TF</b><b class="text-zinc-400">${p}</b><b class="text-zinc-400">USD proxy</b>${BTF.map(([n],i)=>`<span>${n}</span><span class="font-medium ${cl(g[i])}">${W[g[i]+1]}</span><span class="font-medium ${cl(d[i])}">${W[d[i]+1]}</span>`).join('')}</div><p class="mt-2">1H correlation: <b class="${al?'up':'text-zinc-300'}">${al?'✔ ALIGNED':'✘ MIXED'}</b></p><p class="mt-1 text-zinc-400">DXY is not available here. The USD column is the inverse of ${alt}.</p>`}
  catch(e){b.innerHTML='<span class="down">Could not load bias data. Live feeds may be unreachable.</span>'}}
const biasTick=()=>{const d=$('dBias');if(d&&d.open&&biasKey!==state.pair)refreshBias()};

const vLabel=v=>({'STRONG BUY':'Strong bullish setup','BUY':'Bullish setup','SELL':'Bearish setup','HOLD':'No setup'})[v]||v;

/* ---------- render ---------- */
function paint(keep){
  const P=PAIRS[state.pair],pf={type:'price',precision:P.d,minMove:1/10**P.d};
  const first=data[0],last=data[data.length-1],chg=(last.close/first.open-1)*100,upT=chg>=0,col=upT?'#2BB673':'#E5566D';
  const s2=smaOf(data,20),s5=smaOf(data,50),bb=bollinger(data),rs=rsiOf(data),e9d=emaOf(data,9);
  const m=a=>new Map(a.filter(x=>x.value!=null).map(x=>[x.time,x.value]));
  ind={m20:m(s2),m50:m(s5),e9:m(e9d)};closeMap=new Map(data.map(b=>[b.time,b.close]));rsiMap=m(rs);
  [candle,area,e9S,s20,s50,bbU,bbM,bbL].forEach(s=>s.applyOptions({priceFormat:pf}));
  candle.setData(data);
  area.setData(data.map(b=>({time:b.time,value:b.close})));
  area.applyOptions({lineColor:col,topColor:col+'40',bottomColor:col+'00'});
  s20.setData(s2);s50.setData(s5);e9S.setData(e9d);bbU.setData(bb.u);bbM.setData(bb.m);bbL.setData(bb.l);rsiS.setData(rs);
  const I=state.ind;candle.setMarkers(I.engulf?engulfMarks(data):[]);
  candle.applyOptions({visible:state.type==='candle'});area.applyOptions({visible:state.type==='line'});
  s20.applyOptions({visible:!!I.sma20});e9S.applyOptions({visible:!!I.ema9});s50.applyOptions({visible:!!I.sma50});
  [bbU,bbM,bbL].forEach(s=>s.applyOptions({visible:!!I.bb}));
  $('rsiWrap').classList.toggle('hidden',!I.rsi);
  const intraday=TFS[state.tf][0]<86400;
  mainC.applyOptions({timeScale:{timeVisible:intraday,secondsVisible:false}});
  const pk=state.pair+'|'+state.tf;if(pk!==window.__pk){window.__pk=pk;keep=false}   /* new market or timeframe: always jump to its chart */
  if(!keep){const fit=()=>{mainC.priceScale('right').applyOptions({autoScale:true});rsiC.priceScale('right').applyOptions({autoScale:true});mainC.timeScale().fitContent();const r=mainC.timeScale().getVisibleLogicalRange();if(r)rsiC.timeScale().setVisibleLogicalRange(r)};requestAnimationFrame(()=>{fit();setTimeout(fit,150)})}
  setLegend(last,last.time);
  // header
  $('pairName').textContent=state.pair;$('price').textContent=fmt(last.close);
  const el=$('chg');el.className='text-sm font-medium '+(upT?'up':'down');
  el.textContent=`${upT?'+':''}${(last.close-first.open).toFixed(P.d)} (${upT?'+':''}${chg.toFixed(2)}%) · ${TFS[state.tf][2]}`;
  lv=sr(data);drawSR();insights(data,s2,s5,bb,rs,chg);runAIEngine(data,s2,s5,bb,rs);analyzeDraws();
  pver++;autoL=state.ind.auto?autoLines(data):[];sessL=state.ind.sess?sessLevels(data):[];hhL=state.ind.hhll?hhll(data,CFG.pivot):[];maPaint(data);{const st=structure(data);evs=st.ev;trS=st.tr}snap={r:rs[rs.length-1].value,e9:e9d[e9d.length-1].value,px:last.close};
  if(prov==='alpha'){const ref=data.find(b=>b.time>=last.time-86400)||data[0];tk[state.pair]={p:last.close,chg:last.close-ref.open,pct:(last.close/ref.open-1)*100}}
  drawAlerts();if(!$('mkt').classList.contains('hidden'))mktRender();
  drawControls();
}

function insights(d,s2,s5,bb,rs,chg){
  const last=d[d.length-1],v20=s2.at(-1).value,v50=s5.at(-1).value,slope=s5.at(-1).value-s5.at(-11).value;
  const bw=bb.u.map((x,i)=>x.value!=null?(x.value-bb.l[i].value)/bb.m[i].value:null).filter(x=>x!=null);
  const pct=bw.filter(x=>x<=bw.at(-1)).length/bw.length;
  const bull=last.close>v50&&v20>v50&&slope>0,bear=last.close<v50&&v20<v50&&slope<0;
  const dir=bull?'Bullish':bear?'Bearish':'Neutral',st=pct<.35?'consolidation':'trend';
  const label=dir==='Neutral'?'Range-bound':`${dir} ${st}`;
  const r=rs.at(-1).value,rr=r>70?'Overbought':r<30?'Oversold':r>55?'Leaning strong':r<45?'Leaning weak':'Balanced';
  const w=d.slice(-30),hi=Math.max(...w.map(b=>b.high)),lo=Math.min(...w.map(b=>b.low));
  const atr=avg(d.slice(-14).map(b=>(b.high-b.low)/b.close*100));
  $('trend').innerHTML=`<span class="${bull?'up':bear?'down':''}">${label}</span>`;
  $('summary').textContent=`Price is ${last.close>v50?'above':'below'} its 50-period average and the 20-period average is ${v20>v50?'above':'below'} it. Bollinger band width is in the ${Math.round(pct*100)}th percentile of this window, so volatility is ${pct<.35?'compressed':pct>.7?'expanded':'moderate'}.`;
  const row=(k,v,c='')=>`<div class="flex justify-between py-2"><dt class="text-zinc-400">${k}</dt><dd class="font-medium ${c}">${v}</dd></div>`;
  $('stats').innerHTML=row(TFS[state.tf][2]+' change',`${chg>=0?'+':''}${chg.toFixed(2)}%`,chg>=0?'up':'down')
    +row('RSI (14)',`${r.toFixed(1)} · ${rr}`,r>70?'down':r<30?'up':'')
    +row('Nearest support',fmt(lv.S[0]))+row('Nearest resistance',fmt(lv.R[0]))
    +row('Range high',fmt(Math.max(...d.map(b=>b.high))))+row('Range low',fmt(Math.min(...d.map(b=>b.low))))
    +row('Average bar range',atr.toFixed(2)+'%');
}

