/* Builds the price chart and the RSI chart, colours, the legend and the crosshair.
   Part of Gold Diggers FX. Files in js/ load in number order and share one set of names. */
/* ---------- charts ---------- */
const L=LightweightCharts;
const base={layout:{background:{type:'solid',color:'transparent'},textColor:'#a1a1aa',fontFamily:'Figtree, system-ui, sans-serif',fontSize:12},
  grid:{vertLines:{color:'#16161a'},horzLines:{color:'#1c1c21'}},autoSize:true,
  crosshair:{mode:0,vertLine:{color:'#71717a',style:3,labelBackgroundColor:'#3f3f46'},horzLine:{color:'#71717a',style:3,labelBackgroundColor:'#3f3f46'}},
  rightPriceScale:{borderColor:'#27272a',minimumWidth:78},timeScale:{borderColor:'#27272a',rightOffset:4}};
const mainC=L.createChart($('main'),base);
const rsiC=L.createChart($('rsi'),{...base,timeScale:{...base.timeScale,visible:false},rightPriceScale:{...base.rightPriceScale,scaleMargins:{top:.15,bottom:.15}}});
const candle=mainC.addCandlestickSeries({upColor:'#2BB673',downColor:'#E5566D',wickUpColor:'#2BB673',wickDownColor:'#E5566D',borderVisible:false});
const area=mainC.addAreaSeries({lineWidth:2,priceLineVisible:true});
const ln=(c,w=1.5)=>mainC.addLineSeries({color:c,lineWidth:w,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
const e9S=ln('#d6467a'),s20=ln('#facc15'),s50=ln('#38bdf8'),bbU=ln('#c084fc',1),bbM=ln('#c084fc55',1),bbL=ln('#c084fc',1);
const rsiS=rsiC.addLineSeries({color:'#fb923c',lineWidth:2,priceLineVisible:false,priceFormat:{type:'price',precision:1,minMove:.1}});
[70,30].forEach(v=>rsiS.createPriceLine({price:v,color:'#52525b',lineStyle:2,lineWidth:1,axisLabelVisible:true,title:''}));

let syncing=false,xs=false,data=[],closeMap=new Map(),rsiMap=new Map(),ind={};
const link=(a,b)=>a.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(syncing||!r)return;syncing=true;b.timeScale().setVisibleLogicalRange(r);syncing=false});
link(mainC,rsiC);link(rsiC,mainC);

function activeSeries(){return state.type==='candle'?candle:area}
const fmt=v=>v==null?'–':v.toFixed(PAIRS[state.pair].d);

function setLegend(bar,t){
  if(!bar)return;const o=bar.open!=null?bar:{open:bar.close,high:bar.close,low:bar.close,close:bar.close};
  const c=o.close>=o.open?'up':'down';
  let h=`<span class="${c}">O ${fmt(o.open)} &nbsp;H ${fmt(o.high)} &nbsp;L ${fmt(o.low)} &nbsp;C ${fmt(o.close)}</span>`;
  const g=(m)=>m.get(t);
  if(state.ind.sma20)h+=` &nbsp;<span style="color:#facc15">SMA 20 ${fmt(g(ind.m20))}</span>`;
  if(state.ind.ema9)h+=` &nbsp;<span style="color:#d6467a">EMA 9 ${fmt(g(ind.e9))}</span>`;if(state.ind.sma50)h+=` &nbsp;<span style="color:#38bdf8">SMA 50 ${fmt(g(ind.m50))}</span>`;
  $('legend').innerHTML=h;
}
mainC.subscribeCrosshairMove(p=>{
  const b=p.time?data.find(x=>x.time===p.time):data[data.length-1];setLegend(b,p.time||b.time);
  if(xs||!state.ind.rsi)return;xs=true;
  const v=p.time&&rsiMap.get(p.time);v!=null?rsiC.setCrosshairPosition(v,p.time,rsiS):rsiC.clearCrosshairPosition();
  $('rsiVal').textContent=v!=null?v.toFixed(1):'';xs=false});
rsiC.subscribeCrosshairMove(p=>{
  if(xs)return;xs=true;
  const v=p.time&&closeMap.get(p.time);v!=null?mainC.setCrosshairPosition(v,p.time,activeSeries()):mainC.clearCrosshairPosition();
  $('rsiVal').textContent=p.time&&rsiMap.get(p.time)!=null?rsiMap.get(p.time).toFixed(1):'';xs=false});

